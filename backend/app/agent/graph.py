from langgraph.graph import END, StateGraph

from app.agent.nodes import GhostState, claude_node, retrieval_node, sanity_node, stockfish_node

_builder = StateGraph(GhostState)
_builder.add_node("stockfish", stockfish_node)
_builder.add_node("retrieval", retrieval_node)
_builder.add_node("claude", claude_node)
_builder.add_node("sanity", sanity_node)

_builder.set_entry_point("stockfish")
_builder.add_edge("stockfish", "retrieval")
_builder.add_edge("retrieval", "claude")
_builder.add_edge("claude", "sanity")
_builder.add_edge("sanity", END)

ghost_graph = _builder.compile()


async def decide_move(state: GhostState) -> GhostState:
    return await ghost_graph.ainvoke(state)
