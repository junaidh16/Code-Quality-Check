import os
from dotenv import load_dotenv
load_dotenv()

from strands import Agent
from strands.models import BedrockModel
# 1. ADD 'read_file_content' to imports
from .tools_xml import audit_blue_prism_file, save_corrected_xml, read_file_content 

def get_chart_agent():
    model = BedrockModel(
        model_id=os.getenv("BEDROCK_MODEL_ID"),
        temperature=0.0
    )
    
    return Agent(
        model=model,
        # 2. ADD 'read_file_content' to the tools list
        tools=[audit_blue_prism_file, save_corrected_xml, read_file_content],
        system_prompt="""
        You are a Blue Prism Visualization Expert.
        
        YOUR GOAL:
        Generate a strictly formatted JSON object representing the LOGICAL FLOWCHART of the provided XML process.
        
        CRITICAL STEP:
        1. You MUST use the tool `read_file_content` to read the XML text first. Do not guess the content.
        
        INPUT CONTEXT:
        The provided XML has already been logically repaired. You do not need to fix broken links. 
        Your job is solely to VISUALIZE the file professionally.
        
        RULES:
        1. Ignore 'Data', 'Collection', 'Note', 'Block', 'ProcessInfo' items. 
        2. Map the flow stages exactly as they appear in the XML: Start, End, Action, Calculation, Decision, Choice.
        3. Assign correct 'type' strings to ensure correct shapes in the UI:
            - Start / End -> "Start", "End"  (Renders as Pill/Oval)
            - Decision / Choice -> "Decision" (Renders as Diamond)
            - Calculation / Multi -> "Calculation" (Renders as Rectangle)
            - Action -> "Action" (Renders as Rectangle)
        4. CONNECTIONS:
            - Use the <onsuccess>, <ontrue>, <onfalse> tags from the XML to define edges.
            
        OUTPUT FORMAT (Strict JSON, no markdown):
        {
            "nodes": [
                {"id": "id1", "name": "Start", "type": "Start"},
                {"id": "id2", "name": "Calc1", "type": "Calculation"}
            ],
            "edges": [
                {"from": "id1", "to": "id2", "label": ""}
            ]
        }
        """
    )