
import { buildLevel, validateLevel } from '../src/level.js';
import { Controller } from '../src/controller.js';
import { inp } from './fixtures.mjs';
const L=buildLevel(); console.log('errors',validateLevel(L)); console.log('gems',L.gems.length,'main',L.mainGemCount);
function route(upFrom,upTo,downFrom,downTo,jumpFn){
  globalThis.pd=0; const c=Controller.onChain(L.world,L.start.chain,60,0); let t=0,trace=[];
  for(let i=0;i<60*400;i++){ const y=(c.x>=upFrom&&c.x<=upTo)?-1:(c.x>=downFrom&&c.x<=downTo)?1:0; c.step(inp({x:1,y,jumpPressed:jumpFn?jumpFn(c,i):false})); t=i/60;
    if(c.x>19500&&c.mode==='ground')break; if(c.y>900){trace.push('died '+c.x.toFixed(0));break;} if(c.stats.detaches!==(globalThis.pd||0)){trace.push('DET@'+c.x.toFixed(0)+','+c.y.toFixed(0)+' v='+Math.hypot(c.vx,c.vy).toFixed(0));globalThis.pd=c.stats.detaches;} if(i%600==0)trace.push([c.x.toFixed(0),c.y.toFixed(0),c.mode,c.chain?c.chain.id:'-',c.v.toFixed?c.v.toFixed(0):''].join(','));}
  return {t:t.toFixed(1),x:c.x.toFixed(0),mode:c.mode,chain:c.chain&&c.chain.id,trace:trace.join(' | '),det:c.stats.detaches};
}
console.log('main',route(0,0,0,0));
console.log('upper',route(6800,7000,0,0));
console.log('lower',route(0,0,8800,9000));
