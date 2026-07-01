from pydantic import BaseModel, Field
from typing import Literal, Dict, Any
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.messages import AIMessage

from backend.llm import get_llm
from backend.prompts.technical import TECHNICAL_SYSTEM_PROMPT
from backend.state import SupportState

class TechnicalResponseSchema(BaseModel):
    """
    Structured response schema for the Technical Specialist Agent.
    Ensures the model returns the customer message response, categorizes 
    the technical sub-topic, and flags high-priority engineering escalations.
    """
    reply: str = Field(
        description="The customer-facing markdown response. Include step-by-step diagnostic instructions."
    )
    topic: Literal[
        "login", "password", "bug", "crash", "api", "server", "deployment", "performance", "unrelated"
    ] = Field(
        description="The classified technical sub-topic."
    )
    requires_escalation: bool = Field(
        description="Set to True if the issue is a system-wide crash, persistent server outage, or requires developer hotfix."
    )

def technical_node(state: SupportState) -> Dict[str, Any]:
    """
    LangGraph node representing the Technical Specialist Agent.
    
    Reads customer profile metadata and user inquiry from the state,
    invokes the technical support chain, and writes resolution details
    into the shared state registry.
    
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
            "workflow_logs": ["Technical Agent: Empty message history. Execution aborted."]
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
        ("system", TECHNICAL_SYSTEM_PROMPT + "\n\n### Active Customer Profile:\n- Name: {customer_name}\n- Membership Tier: {customer_tier}\n- Account ID: {customer_id}\n- Contact Email: {customer_email}"),
        ("human", "User Technical Inquiry: {query}")
    ])
    
    # 4. Invoke LLM with low temperature (0.1) for high diagnostic precision
    try:
        llm = get_llm(temperature=0.1)
        structured_llm = llm.with_structured_output(TechnicalResponseSchema)
        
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
        
        # Create technical context dict to save under specialist_context
        tech_ctx = {
            "topic": result.topic,
            "requires_escalation": result.requires_escalation,
            "resolved_by": "technical_agent"
        }
        
        # Combine existing specialist context values to avoid erasing other nodes' context
        updated_specialist_context = dict(state.get("specialist_context") or {})
        updated_specialist_context["technical"] = tech_ctx
        
        log_message = (
            f"Technical Agent: Identified query topic as '{result.topic}'. "
            f"Engineering escalation triggered: {result.requires_escalation}."
        )
        
        return {
            "messages": new_messages,
            "specialist_context": updated_specialist_context,
            "is_resolved": True,
            "next_node": None,
            "workflow_logs": [log_message, "Technical Agent: Response generated and state finalized."]
        }
        
    except Exception as e:
        # Fallback response in case of API exceptions
        fallback_reply = (
            "Our system is currently experiencing connection delays diagnosing technical requests. "
            "Our operations team has been notified. Please try again shortly or contact support@example.com."
        )
        
        updated_specialist_context = dict(state.get("specialist_context") or {})
        updated_specialist_context["technical"] = {
            "topic": "error_fallback",
            "requires_escalation": True,
            "error_msg": str(e)
        }
        
        return {
            "messages": [AIMessage(content=fallback_reply)],
            "specialist_context": updated_specialist_context,
            "is_resolved": True,
            "next_node": None,
            "workflow_logs": [f"Technical Agent: Error invoked ({type(e).__name__}). Emitted fallback message and escalated ticket."]
        }
