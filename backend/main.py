import sys
import os
# Add parent directory to sys.path to allow importing 'agent'
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fastapi import FastAPI, UploadFile, File, Form
from fastapi.staticfiles import StaticFiles
import json
from fastapi.middleware.cors import CORSMiddleware
from typing import Union 
import shutil
import os
from dotenv import load_dotenv
import re 
import lxml.etree as ET
import asyncio

load_dotenv()
app = FastAPI(title="Blue Prism Auditor")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/static", StaticFiles(directory=os.path.join(os.path.dirname(__file__), "../frontend")), name="static")

from fastapi.responses import FileResponse
@app.get("/")
async def root():
    return FileResponse(os.path.join(os.path.dirname(__file__), "../frontend/index.html"))

# --- HELPER: Normalize XML ---
def normalize_xml(xml_content):
    try:
        if not xml_content: return ""
        parser = ET.XMLParser(remove_blank_text=True)
        elem = ET.fromstring(xml_content.encode('utf-8'), parser)
        return ET.tostring(elem, pretty_print=True, encoding='unicode')
    except Exception as e:
        print(f"Normalization warning: {e}")
        return xml_content

@app.post("/audit-process")
async def audit_process(
    file: Union[UploadFile, str, None] = File(default=None),
    xml_content: str = Form(default=None),
    user_instructions: str = Form(default=None) # Receive instructions
):
    if isinstance(file, str):
        file = None

    work_dir = "uploads"
    os.makedirs(work_dir, exist_ok=True)
    
    input_path = f"{work_dir}/input_process.xml"
    source_name = "Unknown"

    if file:
        with open(input_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        source_name = file.filename
    elif xml_content:
        with open(input_path, "w", encoding="utf-8") as f:
            f.write(xml_content)
        source_name = "Pasted_Text_Input"
    else:
        return {"error": "Please either upload a file OR paste XML text."}

    # Phase 1: Reviewer Agent
    # --- PARALLEL EXECUTION ---
    print(f"Starting Parallel Analysis for {source_name}...")
    from agent.reviewer_agent import get_reviewer_agent
    from agent.flow_chart_agent import get_chart_agent

    flow_output_path = f"{work_dir}/corrected_process.xml"
    
    # 1. Prepare Agents
    reviewer_agent = get_reviewer_agent()
    chart_agent = get_chart_agent()

    # 2. Prepare Prompts
    flow_prompt = (
        f"Analyze the Blue Prism XML at '{input_path}'. "
        f"Fix broken links (Action/Calculation -> Data/Collection). "
        f"Save the fixed XML to '{flow_output_path}'."
        "Return a brief summary and analysis report."
    )
    
    if user_instructions:
        print(f"Received User Instructions: {user_instructions}")
        flow_prompt += (
            f"\n\n*** USER CUSTOM INSTRUCTIONS ***\n"
            f"{user_instructions}\n"
            f"**********************************\n"
            f"IMPORTANT: The user has provided specific instructions above. "
            f"You MUST prioritize these instructions. "
            f"If they ask for specific changes (renaming, validation, checking), YOU MUST IMPLEMENT THEM in the corrected XML and reporting."
        )
    
    # NOTE: Chart agent reads INPUT directly to avoid waiting for output
    chart_prompt = (
        f"Read the Blue Prism XML at '{input_path}'. "
        "Generate the strictly formatted JSON flow chart (nodes/edges). "
        "Ignore Data/Collection items. Map only logic flow."
    )

    # 3. Run concurrently
    # Use to_thread because these agents are synchronous
    results = await asyncio.gather(
        asyncio.to_thread(reviewer_agent, flow_prompt),
        asyncio.to_thread(chart_agent, chart_prompt)
    )
    
    flow_result = results[0]
    chart_result = results[1]
    
    print("Parallel Analysis Complete.")

    # Read Outputs
    corrected_xml_content = ""
    if os.path.exists(flow_output_path):
        with open(flow_output_path, "r", encoding="utf-8") as f:
            corrected_xml_content = normalize_xml(f.read())
    else:
        corrected_xml_content = "No corrections were needed."

    original_xml_content = ""
    if os.path.exists(input_path):
        with open(input_path, "r", encoding="utf-8") as f:
            original_xml_content = normalize_xml(f.read())

    # Extract Graph Data
    graph_data = None
    try:
        raw_chart = str(chart_result)
        json_match = re.search(r"\{[\s\S]*\}", raw_chart)
        if json_match:
            graph_data = json.loads(json_match.group(0))
    except Exception as e:
        print(f"Chart JSON Parse Error: {e}")
        from agent.xml_parser import extract_graph_data
        graph_data = extract_graph_data(input_path)
        
    # Parse Analysis Report
    analysis_data = {"score": 0, "issues": [], "summary": "Analysis complete."}
    try:
        flow_str = str(flow_result)
        json_match = re.search(r"\{[\s\S]*\}", flow_str)
        if json_match:
            analysis_data = json.loads(json_match.group(0))
        else:
            analysis_data["summary"] = flow_str
            analysis_data["score"] = 80
    except Exception as e:
        analysis_data["summary"] = str(flow_result)

    return {
        "source": source_name,
        "analysis_report": analysis_data,
        "corrected_xml": corrected_xml_content,
        "original_xml": original_xml_content,
        "graph_data": graph_data
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)