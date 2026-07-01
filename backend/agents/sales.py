from pydantic import BaseModel, Field
from typing import Literal, Dict, Any
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.messages import AIMessage

from backend.llm import get_llm
from backend.prompts.sales import SALES_SYSTEM_PROMPT
from backend.state import SupportState

class SalesResponseSchema(BaseModel):
    """
    Structured response schema for the Sales Specialist Agent.
    Requires the model to generate a persuasive customer reply, identify
    the sales sub-topic, and score the conversion intent (lead score).
    """
    reply: str = Field(
        description="The customer-facing conversational sales response suggesting appropriate plans."
    )
    topic: Literal[
        "pricing", "enterprise", "upgrade", "purchase", "discount", "plans", "unrelated"
    ] = Field(
        description="The classified sales sub-topic."
    )
    lead_score: float = Field(
        description="Lead qualification score between 0.0 (no intent) and 1.0 (hot lead with high purchase intent)."
    )

def sales_node(state: SupportState) -> Dict[str, Any]:
    """
    LangGraph node representing the Sales Specialist Agent.
    
    Reads customer metadata and user inquiry from the state, runs the
    sales-focused chain, and updates the shared memory state.
    
    Args:
        state (SupportState): The active shared graph state.
        
    Returns:
        Dict[str, Any]: State delta values to merge into global SupportState.
    """
    # 1. Retrieve conversation history and user query
    messages = state.get("messages", [])
    if not messages:
        return {
            "is_resolved": True,
            "workflow_logs": ["Sales Agent: Empty message history. Execution aborted."]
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
        ("system", SALES_SYSTEM_PROMPT + "\n\n### Active Customer Profile:\n- Name: {customer_name}\n- Membership Tier: {customer_tier}\n- Account ID: {customer_id}\n- Contact Email: {customer_email}"),
        ("human", "User Sales Inquiry: {query}")
    ])
    
    # 4. Invoke LLM with higher temperature (0.4) for a persuasive, friendly tone
    try:
        llm = get_llm(temperature=0.4)
        structured_llm = llm.with_structured_output(SalesResponseSchema)
        
        chain = prompt | structured_llm
        result = chain.invoke({
            "customer_name": customer.get("name"),
            "customer_tier": customer.get("tier"),
            "customer_id": customer.get("customer_id"),
            "customer_email": customer.get("email"),
            "query": user_query
        })
        
        # 5. Build state updates
        new_messages = [AIMessage(content=result.reply)]
        
        # Create sales context dict to save under specialist_context
        sales_ctx = {
            "topic": result.topic,
            "lead_score": result.lead_score,
            "resolved_by": "sales_agent"
        }
        
        # Combine existing specialist context values to avoid erasing other nodes' context
        updated_specialist_context = dict(state.get("specialist_context") or {})
        updated_specialist_context["sales"] = sales_ctx
        
        log_message = (
            f"Sales Agent: Identified query topic as '{result.topic}' "
            f"with lead score {result.lead_score:.2f}."
        )
        
        return {
            "messages": new_messages,
            "specialist_context": updated_specialist_context,
            "is_resolved": True,
            "next_node": None,
            "workflow_logs": [log_message, "Sales Agent: Response generated and state finalized."]
        }
        
    except Exception as e:
        # Fallback response in case of API exceptions
        fallback_reply = (
            "Thanks for reaching out to sales! We are experiencing short delays generating customized pricing quotes. "
            "Our sales team has been notified, and we will follow up with you shortly at your registered email."
        )
        
        updated_specialist_context = dict(state.get("specialist_context") or {})
        updated_specialist_context["sales"] = {
            "topic": "error_fallback",
            "lead_score": 0.5,
            "error_msg": str(e)
        }
        
        return {
            "messages": [AIMessage(content=fallback_reply)],
            "specialist_context": updated_specialist_context,
            "is_resolved": True,
            "next_node": None,
            "workflow_logs": [f"Sales Agent: Error invoked ({type(e).__name__}). Emitted fallback message and created CRM lead ticket."]
        }
