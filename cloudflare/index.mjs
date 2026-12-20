import accountWorker,{activeProductAccess} from "./account.mjs";
import { translateReadingPassage } from "./reader-translation.mjs";

export default {
  fetch(request, env, context) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/reader-translation"){
      if(request.method==='POST')return activeProductAccess(request,env).then(access=>access?translateReadingPassage(request,env,context):Response.json({error:'product-access-required'},{status:401,headers:{'Cache-Control':'no-store'}})).catch(()=>Response.json({error:'account-unavailable'},{status:503,headers:{'Cache-Control':'no-store'}}));
      return translateReadingPassage(request, env, context);
    }
    if (pathname === "/api/account")
      return accountWorker.fetch(request, env);
    return env.ASSETS.fetch(request);
  },
};
