// The owner paused AI work. Routine releases verify core products without making
// a model request; resuming this optional check requires an explicit true flag.
export async function runOptionalAILiveCheck(flag,check){
 if(flag!=='true')return{status:'paused-unverified',invoked:false};
 await check();
 return{status:'verified',invoked:true};
}
