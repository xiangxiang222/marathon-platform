"""Public search index, leads only; search snippets are not reporting evidence."""
import urllib.request, urllib.parse, re, html, json, pathlib, sys, hashlib
from concurrent.futures import ThreadPoolExecutor
BASE=pathlib.Path(__file__).parent

def search(q):
    url='https://www.so.com/s?q='+urllib.parse.quote(q)
    try:
        s=urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=25).read().decode('utf-8','replace')
        items=[]
        for m in re.finditer(r'<h3\b[^>]*class="res-title[^>]*>[\s\S]*?</h3>',s):
            chunk=s[m.start():m.start()+5000]
            title=html.unescape(re.sub('<[^>]+>',' ',m.group()))
            rawurl=re.search(r'data-mdurl="([^"]+)"',m.group())
            if not rawurl: rawurl=re.search(r'href="([^"]+)"',m.group())
            desc=re.search(r'data-result-summary[^>]*>(.*?)</(?:span|p)>',chunk,re.S)
            items.append({'title':title,'url':html.unescape(rawurl.group(1)) if rawurl else '', 'snippet':html.unescape(re.sub('<[^>]+>',' ',desc.group(1))) if desc else ''})
        return {'query':q,'searchUrl':url,'accessedAt':'2026-11-17','results':items}
    except Exception as e:return {'query':q,'error':str(e),'results':[]}
if __name__=='__main__':
    qs=sys.argv[1:]
    with ThreadPoolExecutor(max_workers=3) as pool: data=list(pool.map(search,qs))
    dest=BASE/'leads'/('search-'+hashlib.sha256('|'.join(qs).encode()).hexdigest()[:10]+'.json')
    dest.parent.mkdir(exist_ok=True)
    dest.write_text(json.dumps(data,ensure_ascii=False,indent=2))
    print(json.dumps(data,ensure_ascii=False,indent=2))
