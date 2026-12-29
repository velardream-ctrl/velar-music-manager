/* Russia pilot: local-only guest session. No requests, identity, accounts or invitations. */
import {createState, configOf, nextLevel} from './game.mjs?v=concert-growth-1';
export function installGuestSession({get,set,guestSave,status}){
 status.textContent='Гостевой режим · прогресс на этом устройстве';
 return {
   async save(){guestSave();return true},
   async restart(){set(createState(configOf(get())));guestSave();return true},
   async advance(){const level=nextLevel(get());if(!level)return false;set(createState(level));guestSave();return true},
   canStep:()=>true,canTransition:()=>true
 };
}
