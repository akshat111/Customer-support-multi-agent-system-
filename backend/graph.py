from langgraph.graph import StateGraph, END
from typing import Dict, Any

from backend.state import SupportState
from backend.agents import router_node, billing_node, technical_node, sales_node

def route_specialist_edge(state: SupportState) -> str:
    """
    Conditional routing edge function.
    
    Inspects the state's `routing_decision` dictionary (populated by the Router Node)
    to determine which specialist agent should receive execution next.
    
    Args:
        state (SupportState): The active graph state.
        
    Returns:
        str: The string key of the next node to route to ("billing", "technical", or "sales").
    """
    decision = state.get("routing_decision")
    
    # If the router failed or returned invalid data, fall back to technical support
    if not decision:
        return "technical"
        
    recipient = decision.get("recipient")
    
    # Restrict routing to valid operational nodes
    if recipient in ("billing", "technical", "sales"):
        return recipient
        
    return "technical"  # Default fallback safety check

# 1. Initialize the StateGraph using our shared SupportState schema
workflow = StateGraph(SupportState)

# 2. Register Node functions under logical string names
workflow.add_node("router", router_node)
workflow.add_node("billing", billing_node)
workflow.add_node("technical", technical_node)
workflow.add_node("sales", sales_node)

# 3. Set the Entry Point of the graph.
# The graph will always begin execution at the 'router' node.
workflow.set_entry_point("router")

# 4. Add the Conditional Edge from the Router.
# Based on the output of route_specialist_edge, LangGraph directs the state to:
# - 'billing' node
# - 'technical' node
# - 'sales' node
workflow.add_conditional_edges(
    "router",
    route_specialist_edge,
    {
        "billing": "billing",
        "technical": "technical",
        "sales": "sales"
    }
)

# 5. Define Terminal Edges.
# Once a specialist agent completes their response, the workflow terminates.
workflow.add_edge("billing", END)
workflow.add_edge("technical", END)
workflow.add_edge("sales", END)

# 6. Compile the graph.
# Compilation validates cycles and structures, returning a runnable graph object.
app_graph = workflow.compile()
