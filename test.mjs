import test from 'node:test'
import assert from 'node:assert/strict'
import {filterEvent,world} from './events.ts'
const evt=(type,data={})=>filterEvent({timestamp:new Date().toISOString(),type:'event_msg',payload:{type,...data}})
const start=turn_id=>evt('task_started',{turn_id})
const cmd=(exit_code,command='secret')=>evt('item_completed',{item:{type:'CommandExecution',exit_code,command:[command],aggregated_output:'private'}})
const main={id:'a',events:[start('t'),evt('task_complete')]}
const child={id:'b',parent:'a',events:[start('t'),evt('turn_aborted'),start('u'),evt('item_completed',{item:{type:'SubAgentActivity',kind:'interacted',agent_thread_id:'a'}})]}
test('exclude inherited turns and link real communication',()=>{
 const nodes=world([main,child]);assert.equal(nodes[1].turns,1);assert.equal(nodes[1].messages,1);assert.equal(nodes[0].state,'已结束');assert.equal(nodes[1].peer,'a')
})
test('failure evidence, recovery and privacy',()=>{
 const b={...child,events:[...child.events,cmd(1),cmd(1),cmd(1),cmd(0,'other')]}
 assert.equal(world([main,b])[1].errors,3)
 assert.doesNotMatch(JSON.stringify([b,world([main,b])]),/secret|private/)
 b.events.push(cmd(0));assert.equal(world([main,b])[1].errors,0)
})
