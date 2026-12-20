"""Run actual PostgreSQL tests in an isolated disposable container; no public ports/host mounts."""
import pathlib,subprocess,time
root=pathlib.Path(__file__).resolve().parents[1]
name='aibible-private-workspace-isolation'
image='postgres:16-alpine@sha256:e7642ac3e515e24afb33f63eb6a21f3326e4c0ae6110129f5ef206ee48502c93'
base=['docker','--host=unix:///var/run/docker.sock']
def run(args,**kw):return subprocess.run(base+args,check=True,**kw)
run(['run','--rm','--detach','--name',name,'--network','none','--memory','256m','--cpus','1','--tmpfs','/var/lib/postgresql/data:rw','-e','POSTGRES_PASSWORD=disposable-test-only',image],stdout=subprocess.DEVNULL)
try:
 for _ in range(60):
  if subprocess.run(base+['exec',name,'pg_isready','-h','127.0.0.1','-U','postgres'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode==0:break
  time.sleep(0.5)
 else:raise RuntimeError('PostgreSQL readiness timeout')
 for folder in ['supabase/migrations','tests']:
  run(['exec',name,'mkdir','-p','/work/'+folder])
 files=['tests/private-workspace-fixture.sql','supabase/migrations/20261220110500_adigunaibible_session_lifecycle.sql','supabase/migrations/20261220140000_adigunaibible_private_workspace.sql','tests/private-workspace-isolation.sql']
 for p in files:
  run(['cp',str(root/p),name+':/work/'+p])
 args=['exec',name,'psql','-h','127.0.0.1','-U','postgres','-v','ON_ERROR_STOP=1']
 for p in files:args+=['-f','/work/'+p]
 run(args)

finally:run(['stop',name],stdout=subprocess.DEVNULL)
