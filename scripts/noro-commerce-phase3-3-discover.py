"""Free official URL-index candidate discovery; no archive content or external facts imported."""
import json, pathlib, urllib.parse, time, hashlib, datetime, subprocess
root = pathlib.Path('/private/tmp/noro-phase3-3')
endpoint = 'https://index.commoncrawl.org/CC-MAIN-2026-39-index'
sources = []
domains = {}
for page in range(16):
    query = endpoint + '?' + urllib.parse.urlencode({'url':'*.myshopify.com','output':'json','pageSize':1,'page':page})
    try:
        cached = root / 'commoncrawl-page0.jsonl'
        if page == 0 and cached.exists(): raw = cached.read_bytes()
        else:
            # curl uses the system trust store; Python's local CA bundle is unavailable.
            # TLS verification remains enabled. No -k, proxies or evasion.
            raw = subprocess.check_output(['curl','-fsS','--max-time','45','--max-filesize','5000000','-A','N0roCommerce/1.0 public research',query],stderr=subprocess.PIPE)
            if len(raw)>5_000_000: raise ValueError('source byte limit')
        now = datetime.datetime.now(datetime.timezone.utc).isoformat()
        count = 0
        for line in raw.splitlines():
            try:
                row=json.loads(line); host=urllib.parse.urlsplit(row['url']).hostname
                if host and host.endswith('.myshopify.com') and host.count('.')==2:
                    domains.setdefault(host,{'domain':host,'discovery_source':query,'discovered_at':now,'expected_platform':'shopify','source_class':'OWNED','candidateOnly':True})
                    count+=1
            except (ValueError,KeyError): pass
        sources.append({'url':query,'status':'SUCCESS','retrievedAt':now,'sha256':hashlib.sha256(raw).hexdigest(),'candidateRows':count})
    except Exception as error: sources.append({'url':query,'status':'FAILED','reason':str(error)})
    (root/'candidates.json').write_text(json.dumps({'sources':sources,'records':sorted(domains.values(),key=lambda r:r['domain'])},indent=2))
    print(json.dumps({'page':page,'uniqueCandidates':len(domains),'status':sources[-1]['status']}),flush=True)
    time.sleep(3)
