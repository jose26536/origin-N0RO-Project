"""Phase-scoped inventory; accumulated unrelated dirty work is recorded separately."""
import hashlib,json,pathlib,subprocess
root=pathlib.Path(__file__).resolve().parents[1]
modified=['prisma/schema.prisma','src/lib/noro-data/commerce/scheduler.ts','src/lib/noro-data/commerce/intelligence/company.ts','src/lib/noro-data/commerce/intelligence/processor.ts','src/lib/noro-data/commerce/intelligence/repository.ts']
added=[str(p.relative_to(root)) for p in (root/'scripts').glob('noro-commerce-phase2-5-*') if p.is_file()]
for name in ['history.ts','history.test.ts','history-persistence.test.ts','legal-identity.ts','company-resolution.ts','registry-identity.ts','leads-context.ts','currency-audit.ts','catalog-evidence.ts']:
 added.append('src/lib/noro-data/commerce/intelligence/'+name)
added.extend(str(p.relative_to(root)) for p in (root/'prisma/migrations/20261007002500_noro_commerce_history_assessment').rglob('*') if p.is_file())
added.extend(str(p.relative_to(root)) for p in (root/'docs').glob('noro-commerce-phase2-5-*') if p.is_file())
added.extend(str(p.relative_to(root)) for p in (root/'docs/noro-commerce-phase2-5-evidence').rglob('*') if p.is_file())
out='docs/noro-commerce-phase2-5-files-changed.json';added.append(out)
prior={x['file']:x.get('afterSha256') for x in json.loads((root/'docs/noro-commerce-phase2-files-changed.json').read_text())['files']}
files=[]
for name in sorted(set(modified+added)):
 p=root/name
 files.append({'file':name,'change':'MODIFIED_EXISTING' if name in modified else 'ADDED','beforeSha256':prior.get(name) if name in modified else None,'afterSha256':None if name==out else hashlib.sha256(p.read_bytes()).hexdigest(),'bytes':None if name==out else p.stat().st_size})
status=subprocess.check_output(['git','status','--porcelain=v1','-uall'],cwd=root,text=True)
diff=subprocess.check_output(['git','diff','--stat'],cwd=root,text=True)
(root/'docs/noro-commerce-phase2-5-evidence/git-status.txt').write_text(status)
(root/'docs/noro-commerce-phase2-5-evidence/git-diff-stat.txt').write_text(diff)
result={'branch':subprocess.check_output(['git','branch','--show-current'],cwd=root,text=True).strip(),'head':subprocess.check_output(['git','rev-parse','HEAD'],cwd=root,text=True).strip(),'modifiedExistingCodeFiles':modified,'files':files,'notes':['Phase-only inventory; git status/diff include unrelated pre-existing accumulated work.','Untracked pre-existing scheduler before hash was not available in the prior Phase 2 manifest; three query projections were narrowed.','Self-manifest hash/size are null. Generated status/diff files are snapshots, not a patch for this phase.','No source evidence is presented as synthetic; test fixtures and the legacy scheduler artifact are excluded from real cohort metrics.']}
(root/out).write_text(json.dumps(result,indent=2))
print(json.dumps({'modifiedExisting':len(modified),'phaseFiles':len(files),'bytes':sum(f['bytes'] or 0 for f in files),'branch':result['branch']}))
