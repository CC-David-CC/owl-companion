import {describe,expect,it} from './test-shim.ts';
import {OwlSession} from '../src/model/owlSession.ts';
import {decodeSave as decodeOwl,encodeSave as encodeOwl} from '../src/model/save.ts';

describe('bounded owl imports',()=>{
 it('accepts an actual completed firefly round with its valid negative timer',()=>{const owl=new OwlSession('test');owl.startActivity('firefly',3);for(let i=0;i<100&&owl.phase==='playing';i++)owl.advance(250);expect(owl.phase).toBe('result');expect(owl.firefly!.snapshot().stepRemainingMs).toBeLessThan(0);expect(()=>decodeOwl(encodeOwl(owl))).not.toThrow()});
 it('rejects oversized owl activity arrays and out-of-range options',()=>{const owl=new OwlSession('test');owl.startActivity('blink',1);const b=JSON.parse(encodeOwl(owl));b.payload.blink.pattern=Array(5000).fill(0);expect(()=>decodeOwl(JSON.stringify(b))).toThrow();owl.startActivity('match',1);const m=JSON.parse(encodeOwl(owl));m.payload.match.options=[0,1,500];expect(()=>decodeOwl(JSON.stringify(m))).toThrow()});
});
