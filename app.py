import urllib.request
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from flask import Flask, render_template, jsonify

app = Flask(__name__)

class ReleaseNotesHTMLParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.updates = []
        self.current_type = "General"
        self.current_html = []
        self.current_text = []
        self.in_h3 = False
        self.h3_text = ""

    def handle_starttag(self, tag, attrs):
        if tag == 'h3':
            self.save_current_update()
            self.in_h3 = True
            self.h3_text = ""
        else:
            attr_str = "".join([f' {k}="{v}"' for k, v in attrs])
            self.current_html.append(f"<{tag}{attr_str}>")

    def handle_endtag(self, tag):
        if tag == 'h3':
            self.in_h3 = False
            self.current_type = self.h3_text.strip()
        else:
            self.current_html.append(f"</{tag}>")

    def handle_data(self, data):
        if self.in_h3:
            self.h3_text += data
        else:
            self.current_html.append(data)
            self.current_text.append(data)

    def save_current_update(self):
        html_content = "".join(self.current_html).strip()
        text_content = "".join(self.current_text).strip()
        text_content = " ".join(text_content.split())
        if html_content or text_content:
            self.updates.append({
                "type": self.current_type,
                "html": html_content,
                "text": text_content
            })
        self.current_html = []
        self.current_text = []

    def parse_content(self, html):
        self.feed(html)
        self.save_current_update()
        return self.updates

def fetch_and_parse_notes():
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req) as response:
        xml_data = response.read()
    
    root = ET.fromstring(xml_data)
    entries = root.findall('atom:entry', ns)
    
    all_updates = []
    for entry in entries:
        title = entry.find('atom:title', ns).text  # Usually the date (e.g. "June 15, 2026")
        entry_id = entry.find('atom:id', ns).text
        
        # Extract the alternate link if present
        link_elem = entry.find('atom:link[@rel="alternate"]', ns)
        link = link_elem.get('href') if link_elem is not None else "https://cloud.google.com/bigquery/docs/release-notes"
        
        content_element = entry.find('atom:content', ns)
        content_html = content_element.text if content_element is not None else ""
        
        # Parse the HTML to split features/fixes/etc.
        parser = ReleaseNotesHTMLParser()
        parsed_updates = parser.parse_content(content_html)
        
        for index, update in enumerate(parsed_updates):
            # Formulate a unique key for each parsed sub-update
            sub_id = f"{entry_id}#{index}"
            all_updates.append({
                "id": sub_id,
                "date": title,
                "type": update["type"],
                "html": update["html"],
                "text": update["text"],
                "link": link
            })
            
    return all_updates

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/release-notes")
def get_release_notes():
    try:
        notes = fetch_and_parse_notes()
        return jsonify({
            "status": "success",
            "data": notes
        })
    except Exception as e:
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
