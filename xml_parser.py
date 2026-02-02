import lxml.etree as ET

def extract_graph_data(xml_file_path: str):
    """
    Parses a Blue Prism XML file and extracts graph nodes and edges.
    
    Returns:
        dict: {
            "nodes": [{"id": str, "name": str, "type": str}, ...],
            "edges": [{"from": str, "to": str, "label": str}, ...]
        }
    """
    try:
        tree = ET.parse(xml_file_path)
        root = tree.getroot()
        
        nodes = []
        edges = []
        
        # 1. Extract Stages (Nodes)
        # In Blue Prism, every <stage> is a node.
        # Ideally, we key them by their 'stageid' attribute.
        for stage in root.xpath("//stage"):
            stage_id = stage.get("stageid")
            stage_name = stage.get("name", "Unnamed").replace("BP_Processed_", "")
            stage_type = stage.get("type", "Unknown")
            print(f"DEBUG: Found stage '{stage_name}' with type '{stage_type}'")
            
            # Filter out non-flow items
            if stage_type in ["Data", "Collection", "Note", "Block", "ProcessInfo"]:
                continue
            
            if not stage_id:
                continue
                
            nodes.append({
                "id": stage_id,
                "name": stage_name,
                "type": stage_type,
                # Store full attribs for "Click to Inspect"
                # Convert to regular dict for JSON serialization
                "properties": dict(stage.attrib) 
            })
            
            # 2. Extract Links (Edges)
            # Links are typically defined within the <stage> text or separate elements.
            # In standard Blue Prism XML, flow is defined by <onsuccess> tags inside a stage.
            # <onsuccess> leads to the stageid of the next stage.
            
            on_success = stage.find("onsuccess")
            if on_success is not None:
                target_id = on_success.text
                if target_id:
                    edges.append({
                        "from": stage_id,
                        "to": target_id,
                        "label": "" # Default flow
                    })
            
            # Additional links for Decision / Choice stages
            # Decision stages have <ontrue> and <onfalse>
            on_true = stage.find("ontrue")
            if on_true is not None:
                target_id = on_true.text
                if target_id:
                     edges.append({
                        "from": stage_id,
                        "to": target_id,
                        "label": "Yes"
                    })
                    
            on_false = stage.find("onfalse")
            if on_false is not None:
                target_id = on_false.text
                if target_id:
                     edges.append({
                        "from": stage_id,
                        "to": target_id,
                        "label": "No"
                    })

            # Choice stages are complex (multiple choices), keeping it simple for now.
            
        
        # Post-processing: Filter edges to ensure they only connect valid nodes
        valid_ids = {n["id"] for n in nodes}
        filtered_edges = [
            e for e in edges 
            if e["from"] in valid_ids and e["to"] in valid_ids
        ]
            
        return {"nodes": nodes, "edges": filtered_edges}
        
    except Exception as e:
        print(f"Error parsing graph data: {e}")
        return {"nodes": [], "edges": []}
