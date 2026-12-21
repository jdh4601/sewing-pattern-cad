import { createSquareDocument } from '../model/samples';
import { MemoryRecoveryStorage, loadRecovery, saveRecovery } from './recovery';

it('keeps the last good snapshot when an edit fails validation or quota is exhausted', async () => {
  const storage = new MemoryRecoveryStorage();
  expect(await loadRecovery(storage)).toEqual({ok:true,value:null});
  const doc = createSquareDocument();
  expect((await saveRecovery(storage,doc)).ok).toBe(true);
  const invalid = createSquareDocument();
  invalid.points[0]!.x = {kind:'formula',expression:'1/0',offset:0,locked:false};
  expect((await saveRecovery(storage,invalid)).ok).toBe(false);
  expect(await loadRecovery(storage)).toEqual({ok:true,value:doc});
  const full = {read:()=>storage.read(), write:async()=>{throw {name:'QuotaExceededError'};}};
  expect(await saveRecovery(full,{...doc,displayUnit:'cm'})).toMatchObject({error:{code:'quota'}});
  expect(await loadRecovery(storage)).toEqual({ok:true,value:doc});
});

it('reports corrupt snapshots and storage failures', async () => {
  const storage = new MemoryRecoveryStorage();
  await storage.write('corrupt');
  expect((await loadRecovery(storage)).ok).toBe(false);
  const failed = async () => {throw Error('offline');};
  const broken = {read:failed,write:failed};
  expect(await loadRecovery(broken)).toMatchObject({error:{code:'read-failed'}});
  expect(await saveRecovery(broken,createSquareDocument())).toMatchObject({error:{code:'write-failed'}});
});
