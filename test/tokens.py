# What an AI spent its tokens on, from the records of its session: python test/tokens.py agent-1.jsonl agent-2.jsonl
# Prints sums only, never the content. 'in' = thousands of tokens that came into the context, by kind.
import json,sys,os,collections,re
ENGINE=os.environ.get('ENGINE','engine')  # part of the path of the engine's folder in the test
def kind(u):
    n=u['name']; q=json.dumps(u['input'],ensure_ascii=False)
    if n=='Read':
        f=u['input'].get('file_path','')
        if re.search(r'\.(png|jpe?g|webp)$',f): return 'picture'
        if f.endswith('.md'): return 'manual'
        if 'engine' in f: return 'engine code'
        return 'reread own file'
    if n in('Write','Edit'): return 'write/edit answer'
    if n=='Bash' and 'node_modules/three' in q and re.search(r'grep|sed|cat|awk',q) and not 'cat >' in q: return 'three source'
    if n=='Bash' and ENGINE in q and re.search(r'(cat|sed|head|tail|grep)[^;]*\.(js|html)',q) and not re.search(r'cat >',q) : return 'engine source'
    if re.search(r'(AGENTS|MORE|MOOD|THREE|LAND|CARS|README)\.md|dango\.js"? (more|mood|three|how|land|cars|own)',q): return 'manual'
    if re.search(r'(grep|sed|cat|head|awk|cut)[^|]*(engine/|/three/|node_modules)',q): return 'engine code'
    if re.search(r'dango\.js|node .*(shot|test|check)',q): return 'tool run'
    return 'other command'
def L(c):
    if isinstance(c,str): return len(c)
    s=0
    for y in c or []:
        s+= 5000 if y.get('type')=='image' else len(y.get('text','') or '')
    return s
for f in sys.argv[1:]:
    name=f.replace('\\','/').split('/')[-1]
    use={}; order=[]; seen={}; pend=[]; inn=collections.Counter(); cnt=collections.Counter(); wr=collections.Counter()
    prev=None; first=None; lastid=None
    for l in open(f,encoding='utf8'):
        try:o=json.loads(l)
        except: continue
        m=o.get('message') or {}; c=m.get('content')
        if o.get('type')=='assistant':
            u=m.get('usage') or {}; ctx=u.get('input_tokens',0)+u.get('cache_read_input_tokens',0)+u.get('cache_creation_input_tokens',0)
            if m.get('id')!=lastid:
                if first is None: first=ctx
                elif pend:
                    d=ctx-prev[0]-prev[1]; tot=sum(p[1] for p in pend) or 1
                    for k,s in pend: inn[k]+=d*s/tot
                pend=[]; lastid=m.get('id'); order.append(lastid)
            prev=(ctx,u.get('output_tokens',0)); seen[lastid]=prev
            for y in c or []:
                if y.get('type')=='tool_use':
                    use[y['id']]=y; cnt[kind(y)]+=1; wr[y['name']]+=len(json.dumps(y['input'],ensure_ascii=False))
        elif isinstance(c,list):
            for y in c:
                if isinstance(y,dict) and y.get('type')=='tool_result': pend.append((kind(use[y['tool_use_id']]) if y['tool_use_id'] in use else '?',L(y.get('content'))+20))
    out=sum(v[1] for v in seen.values()); print('\n'+name,'turns',len(order),'start',first,'end',sum(prev),'output tok',out)
    print('  in :',{k:round(v/1000,1) for k,v in inn.most_common()}); print('  calls:',dict(cnt)); print('  wrote kchar:',{k:round(v/1000) for k,v in wr.items()})
