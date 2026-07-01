from pydantic import BaseModel, Field
from typing import Literal, Dict, Any
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.messages import AIMessage

from backend.llm import get_llm
from backend.prompts.billing import BILLING_SYSTEM_PROMPT
from backend.state import SupportState

class BillingResponseSchema(BaseModel):
    """
    Structured response schema for the Billing Specialist Agent.
    Enforces that the agent determines the billing category, generates 
    the customer-facing response, and flags escalation requirements.
    """
    reply: str = Field(
        description="The customer-facing response message. Must be polite, professional, and address the query."
    )
    topic: Literal["refund", "subscription", "invoice", "pricing", "payment_failure", "unrelated"] = Field(
        description="The classified billing sub-topic."
    )
    requires_escalation: bool = Field(
        description="Set to True if the request requires human review, manager approval (like enterprise refunds), or complex adjustments."
    )

def billing_node(state: SupportState) -> Dict[str, Any]:
    """
    LangGraph node representing the Billing Specialist Agent.
    
    Reads customer profile metadata and the user message from the state,
    invokes the billing chain, and updates the shared memory state.
    
    Args:
        state (SupportState): The active shared graph state.
        
    Returns:
        Dict[str, Any]: State delta values to merge into global SupportState.
    """
    # 1. Retrieve the conversation history and user query
    messages = state.get("messages", [])
    if not messages:
        return {
            "is_resolved": True,
            "workflow_logs": ["Billing Agent: Empty message history. Execution aborted."]
        }
    
    user_query = messages[-1].content
    
    # 2. Extract and format customer info metadata from state (fallback if None)
    customer = state.get("customer_info") or {
        "customer_id": "C-UNKNOWN",
        "name": "Valued Customer",
        "email": "customer@example.com",
        "tier": "basic"
    }
    
    # 3. Create the prompt template, appending customer profile details
    prompt = ChatPromptTemplate.from_messages([
        ("system", BILLING_SYSTEM_PROMPT + "\n\n### Active Customer Profile:\n- Name: {customer_name}\n- Membership Tier: {customer_tier}\n- Account ID: {customer_id}\n- Contact Email: {customer_email}"),
        ("human", "User Billing Inquiry: {query}")
    ])
    
    # 4. Invoke LLM with slight temperature for a conversational customer support tone
    try:
        # Load LLM client from factory (temp 0.2 balance between determinism and natural phrasing)
        llm = get_llm(temperature=0.2)
        structured_llm = llm.with_structured_output(BillingResponseSchema)
        
        chain = prompt | structured_llm
        result = chain.invoke({
            "customer_name": customer.get("name"),
            "customer_tier": customer.get("tier"),
            "customer_id": customer.get("customer_id"),
            "customer_email": customer.get("email"),
            "query": user_query
        })
        
        # 5. Build state updates
        # Append agent's reply to the message history list
        new_messages = [AIMessage(content=result.reply)]
        
        # Create billing context dict to save under specialist_context
        billing_ctx = {
            "topic": result.topic,
            "requires_escalation": result.requires_escalation,
            "resolved_by": "billing_agent"
        }
        
        # Combine existing specialist context values to avoid erasing other nodes' context
        updated_specialist_context = dict(state.get("specialist_context") or {})
        updated_specialist_context["billing"] = billing_ctx
        
        log_message = (
            f"Billing Agent: Identified query topic as '{result.topic}'. "
            f"Escalation required: {result.requires_escalation}."
        )
        
        return {
            "messages": new_messages,
            "specialist_context": updated_specialist_context,
            "is_resolved": True,
            "next_node": None,  # Signals end of Specialist workflow stage
            "workflow_logs": [log_message, "Billing Agent: Response generated and state finalized."]
        }
        
    except Exception as e:
        # Fallback response in case of API exceptions
        fallback_reply = (
            "We apologize, but we are currently experiencing technical difficulties resolving your billing query. "
            "Our team has been notified, and we will follow up with you via email shortly."
        )
        
        updated_specialist_context = dict(state.get("specialist_context") or {})
        updated_specialist_context["billing"] = {
            "topic": "error_fallback",
            "requires_escalation": True,
            "error_msg": str(e)
        }
        
        return {
            "messages": [AIMessage(content=fallback_reply)],
            "specialist_context": updated_specialist_context,
            "is_resolved": True,
            "next_node": None,
            "workflow_logs": [f"Billing Agent: Error invoked ({type(e).__name__}). Emitted fallback message and escalated ticket."]
        }
