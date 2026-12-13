from fastapi import FastAPI
import requests

# Setup
app = FastAPI()
webarchive = "https://web.archive.org/"
# Setup end

# api system
@app.get("/save")
def do_save(url: str):
    try:
        with requests.Session() as session:
            req = session.get(f"{webarchive}save/{url}", timeout=(5, 25))
            req.raise_for_status()
            return {"status": "success", "url": url, "answer": req.text}
    except requests.RequestException:
        return {"status": "error"}

# api system end
