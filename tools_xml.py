import lxml.etree as ET
from strands import tool
import os

@tool
def read_file_content(file_path: str):
    """
    Reads and returns the content of a file.
    Use this to read the XML file before analyzing or fixing it.
    """
    try:
        with open(file_path, "r", encoding="utf-8") as f:
            return f.read()
    except Exception as e:
        return f"Error reading file: {str(e)}"

@tool
def audit_blue_prism_file(file_path: str):
    """
    Parses a Blue Prism XML file and checks for process logic errors.
    Specifically checks for 'Action' or 'Calculation' stages linking to 'Data' or 'Collection' stages.
    """
    try:
        tree = ET.parse(file_path)
        root = tree.getroot()
        
        issues = []
        
        # specific check for Action/Calculation -> Data/Collection
        # This requires finding stages and checking their links (onsuccess, etc)
        stages = {stage.get('stageid'): stage for stage in root.findall(".//stage")}
        
        for stage in stages.values():
            stage_type = stage.get('type')
            stage_name = stage.get('name')
            
            # Check links
            # Links are usually in <onsuccess> -> <stageid>... </stageid> (or sometimes just the text of the element depending on BP version, usually text)
            # Assuming standard BP XML where onsuccess contains the target stage ID.
            
            links = []
            onsuccess = stage.find('onsuccess')
            if onsuccess is not None:
                links.append(onsuccess.text)
                
            ontrue = stage.find('ontrue')
            if ontrue is not None:
                links.append(ontrue.text)
                
            onfalse = stage.find('onfalse')
            if onfalse is not None:
                links.append(onfalse.text)
            
            for target_id in links:
                if target_id in stages:
                    target_stage = stages[target_id]
                    target_type = target_stage.get('type')
                    target_name = target_stage.get('name')
                    
                    if stage_type in ['Action', 'Calculation', 'MultiCalculation']:
                        if target_type in ['Data', 'Collection']:
                             issues.append(f"Logic Error: Stage '{stage_name}' ({stage_type}) links to '{target_name}' ({target_type}). This is invalid flow.")

        return issues if issues else "No logic flow issues found."

    except Exception as e:
        return f"Error auditing XML: {str(e)}"

@tool
def save_corrected_xml(output_path: str, xml_content: str):
    """
    Saves the text content to the specified file path.
    Use this to save the corrected XML exactly as you generated it.
    """
    try:
        with open(output_path, "w", encoding="utf-8") as f:
            f.write(xml_content)
        return f"File successfully saved to {output_path}"
    except Exception as e:
        return f"Save failed: {str(e)}"