import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {patchShouldAutoOpen,dismissPatchVersion,PATCH_VERSION,PATCH_DISMISS_KEY,MULTIPLAYER_STEPS,PATCH_GAMES,MINECRAFT_SERVER_ADDRESS} from '../src/services/patch-notes.js';
test('patch mute is versioned, survives reload and does not clear player data',()=>{
 const data=new Map([['player-world','preserved']]);const storage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};
 assert.equal(patchShouldAutoOpen(storage),true);assert.equal(dismissPatchVersion(storage),true);assert.equal(patchShouldAutoOpen(storage),false);assert.equal(data.get('player-world'),'preserved');assert.equal(data.get(PATCH_DISMISS_KEY),PATCH_VERSION);assert.equal(patchShouldAutoOpen(storage,'next-update'),true);
 assert.equal(patchShouldAutoOpen({getItem(){throw Error('blocked');}}),true);assert.equal(dismissPatchVersion(null),false);
});
test('patch content introduces seven installed games and includes all six original guide screenshots in order',async()=>{
 assert.equal(PATCH_GAMES.length,7);assert.equal(MULTIPLAYER_STEPS.length,6);assert.match(MINECRAFT_SERVER_ADDRESS,/^wss:\/\/.*\/v1\/minecraft\/multiplayer$/);
 for(let index=1;index<=6;index++)assert.ok((await stat(`public/assets/patch-notes/2026-10-18/multiplayer-${index}.png`)).size>10000);
 const source=await readFile('src/ui/patch-notes.js','utf8');assert.match(source,/showModal\(/);assert.match(source,/IntersectionObserver/);assert.match(source,/data-copy-server/);assert.match(source,/data-patch-dismiss/);
});
