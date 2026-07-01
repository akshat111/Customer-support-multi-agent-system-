from pydantic import BaseModel, Field
from typing import Literal, Dict, Any
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.messages import HumanMessage

from backend.llm import get_llm
from backend.prompts.router import ROUTER_SYSTEM_PROMPT
from backend.state import SupportState

class RouterOutputSchema(BaseModel):
    """
    Pydantic schema enforcing structured response formatting from the LLM.
    Used by LangChain's .with_structured_output() interface to ensure the model
    returns validated, typed fields.
    """
    category: Literal["billing", "technical", "sales"] = Field(
        description="The classified category for the user query. Must be exactly 'billing', 'technical', or 'sales'."
    )
    confidence: float = Field(
        description="The confidence score of classification between 0.0 and 1.0."
    )
    reasoning: str = Field(
        description="A single sentence explanation of the reasoning behind the routing choice."
    )

def router_node(state: SupportState) -> Dict[str, Any]:
    """
    LangGraph node that triages the customer query and determines the next specialist agent.
    
    Args:
        state (SupportState): The current shared graph state.
        
    Returns:
        Dict[str, Any]: State updates to be merged into the global SupportState.
    """
    # 1. Retrieve the latest message from the conversation history
    messages = state.get("messages", [])
    if not messages:
        # Fail-safe check: If no messages exist, default to technical routing
        return {
            "category": "technical",
            "next_node": "technical",
            "routing_decision": {
                "recipient": "technical",
                "confidence": 1.0,
                "reasoning": "No messages found in history. Reverted to default technical route."
            },
            "workflow_logs": ["Router: Empty message history. Routed to technical support."]
        }
        
    # Extract the string content of the last user query
    user_query = messages[-1].content
    
    # 2. Build the Chat Prompt using the system instructions and the user inquiry
    prompt = ChatPromptTemplate.from_messages([
        ("system", ROUTER_SYSTEM_PROMPT),
        ("human", "User Inquiry: {query}")
    ])
    
    # 3. Request LLM client from the factory with low temperature for deterministic classification
    try:
        llm = get_llm(temperature=0.0)
        
        # Enforce structured output binding. The LLM will use function-calling schemas
        # to respond in the shape of our RouterOutputSchema.
        structured_llm = llm.with_structured_output(RouterOutputSchema)
        
        # Assemble the input prompts and execute completion
        chain = prompt | structured_llm
        result = chain.invoke({"query": user_query})
        
        # 4. Map the structured response to our shared SupportState schema keys
        decision = {
            "recipient": result.category,
            "confidence": result.confidence,
            "reasoning": result.reasoning
        }
        
        log_message = (
            f"Router: Classified as '{result.category}' "
            f"({result.confidence * 100:.1f}% confidence). "
            f"Reasoning: {result.reasoning}"
        )
        
        return {
            "category": result.category,
            "routing_decision": decision,
            "next_node": result.category,  # Controls conditional edge routing target
            "workflow_logs": [log_message]
        }
        
    except Exception as e:
        # 5. Production-grade error boundary: Catch rate limits, network outages, or model failures.
        # Fall back to 'technical' classification so the execution graph never crashes.
        error_decision = {
            "recipient": "technical",
            "confidence": 0.0,
            "reasoning": f"Exception raised during classification: {str(e)}"
        }
        
        return {
            "category": "technical",
            "routing_decision": error_decision,
            "next_node": "technical",
            "workflow_logs": [f"Router: Internal error occurred ({type(e).__name__}). Fallback route to technical applied."]
        }
