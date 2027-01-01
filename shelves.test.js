import test from 'node:test'
import assert from 'node:assert/strict'
import { moveOnShelf } from './shelves.js'

test('Shelf controls work with no pieces and with a single incomplete row',()=>{
  assert.equal(moveOnShelf(0,0,3,1,0),0)
  assert.equal(moveOnShelf(0,1,2,0,-1),0)
  assert.equal(moveOnShelf(0,2,3,0,1),1)
})

test('Navigation crosses shelf pages, skipping empty positions in the last row',()=>{
  assert.equal(moveOnShelf(3,8,3,0,1),6)
  assert.equal(moveOnShelf(5,8,3,0,1),2)
  assert.equal(moveOnShelf(1,8,3,0,-1),7)
  assert.equal(moveOnShelf(0,8,3,-1,0),7)
  assert.equal(moveOnShelf(7,8,3,1,0),0)
})

test('Every piece is reachable in portrait and landscape',()=>{
  for(const columns of [2,3]) for(let count=1;count<=24;count++){
    const visited=new Set()
    let i=0
    for(let j=0;j<count;j++) {
      visited.add(i)
      i=moveOnShelf(i,count,columns,1,0)
      const below=moveOnShelf(i,count,columns,0,1)
      assert.ok(below>=0 && below<count)
      assert.equal(moveOnShelf(below,count,columns,0,-1),i)
    }
    assert.equal(visited.size,count)
  }
})
