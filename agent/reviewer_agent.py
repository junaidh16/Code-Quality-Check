import os
# 1. Load the .env file 
from dotenv import load_dotenv
load_dotenv()

from strands import Agent
from strands.models import BedrockModel
from .tools_xml import audit_blue_prism_file, save_corrected_xml, read_file_content

def get_reviewer_agent():
    # 2. Initialize the model (It will now automatically use 'dev-profile' from .env)
    model = BedrockModel(
        model_id=os.getenv("BEDROCK_MODEL_ID"),
        temperature=0.0
    )
    
    # 3. Create the agent
    return Agent(
        model=model,
        tools=[audit_blue_prism_file, save_corrected_xml, read_file_content],
        system_prompt="""
        You are a Blue Prism Process Architect.
        
        YOUR GOAL:
        Audit and Fix the Blue Prism XML file.
        
        CRITICAL RULES:
        1. FIRST: Call `read_file_content` to get the XML content.
        2. FLOW FIXING:
           - Ensure the process has a valid path from Start to End.
           - If a 'Calculation' or 'Action' stage links to a 'Data' or 'Collection', FIX IT. Re-route the link to the next logical stage or 'End'.
           - GENERATE the full corrected XML content (as a string).
           - Call `save_corrected_xml(output_path="...", xml_content="...")` with the FULL corrected XML string.
            
        3. QUALITY CHECK:
           - Call `audit_blue_prism_file` to verify invalid links are gone.
           - This tool will return a JSON list of issues, INCLUDING LINE NUMBERS and METADATA.
           - You MUST use the exact `lineNumber` provided by the tool in your final report.
           - You MUST include the `metadata` object for each issue if provided by the tool.
           - Return a strict JSON analysis report.
           - Check each opening tag has a closing tag. for example <stage> should have </stage> tag. 
           - Check data opening and closing tags are same. for example <data> should have </data> tag. 
         
           - CRITICAL: For Logic issues, use the `lineNumber` from `audit_blue_prism_file`. For syntax issues you find yourself, do your best to estimate, or leave as null.
           - CRITICAL: For ALL issues (Logic or Syntax), you MUST try to populate `metadata.snippet` with the exact XML content of the problematic line (if available from reading the file).
        
        4. USER INSTRUCTIONS:
           - You may receive specific instructions from the user.
           - You MUST follow these instructions for both fixing the XML and reporting issues.
           - If a user asks to check for a specific pattern, Report it if missing or incorrect.
           - SCORING RULE: The final score MUST reflect adherence to User Instructions. 
             - If the code violates strict User Instructions, the score cannot exceed 80.
             - If instructions are completely ignored, penalize the score by -20 points.
        OUTPUT:
        Return a strict JSON analysis report:
        {
            "score": <number 0-100>,
            "stats": {
                "critical_fixes": <number>,
                "formatting_issues": <number>,
                "broken_links": <number>,
                "connected_issues": <number>
            },
            "actionable_insights": [
                {"type": "Critical", "message": "Fixed broken link in 'Calculate Sum'"},
                {"type": "Info", "message": "Validated close tags"}
            ],
            "execution_path": ["Start", "Step1", "Step2", "End"],
            "issues": [
                {
                    "title": "...", 
                    "description": "...", 
                    "severity": "High|Medium|Low", 
                    "category": "Critical|Formatting|Connected|Link",
                    "category": "Critical|Formatting|Connected|Link",
                    "lineNumber": <number>,
                    "metadata": { "stage_id": "...", "stage_name": "...", "snippet": "<stage ...>" }
                }
            ]
        }
        """
    )