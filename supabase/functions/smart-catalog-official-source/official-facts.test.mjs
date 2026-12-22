import test from "node:test";import assert from "node:assert/strict";import {extractOfficialHours} from "./official-facts.mjs";
const params={expectedNames:["Example Museum"],expectedLocality:"Florence",sourceUrl:"https://example.org/museum",observedAt:"2026-12-22T00:00:00Z"};
const spec={"@type":"OpeningHoursSpecification",dayOfWeek:["https://schema.org/Monday","Tuesday"],opens:"09:00",closes:"17:00"};
const node={"@context":"https://schema.org","@type":"Museum",name:"Example Museum",address:{"@type":"PostalAddress",addressLocality:"Florence"},openingHoursSpecification:spec};
const html=x=>'<script type="application/ld+json">'+JSON.stringify(x)+'</script>';
test("exact museum and city yields source candidate, never publication",()=>{let x=extractOfficialHours(html(node),params);assert.equal(x.state,"source_evidence");assert.equal(x.fields.openingHoursSpecification[0].opens,"09:00");assert.equal(x.publicationAuthorized,false);assert.equal(x.requiresFreshnessAndExceptionReview,true)});
test("graph and canonical context",()=>assert.equal(extractOfficialHours(html({"@context":"https://schema.org","@graph":[{...node,"@context":"https://schema.org"}]}),params).state,"source_evidence"));
test("wrong city and wrong name fail closed",()=>{for(const n of [{...node,name:"Different Museum"},{...node,address:{addressLocality:"Rome"}}])assert.equal(extractOfficialHours(html(n),params).reason,"identity_not_confirmed")});
test("duplicate target fails closed",()=>assert.equal(extractOfficialHours(html([node,node]),params).reason,"ambiguous_entity"));
test("invalid, closed and overnight hours not used",()=>{for(const s of [{...spec,opens:"24:00"},{...spec,closes:"09:00"},{...spec,opens:"18:00",closes:"03:00"},{...spec,dayOfWeek:"Funday"},{...spec,validFrom:"2026-02-31"}])assert.equal(extractOfficialHours(html({...node,openingHoursSpecification:s}),params).reason,"no_supported_hours")});
test("valid date windows retained",()=>assert.equal(extractOfficialHours(html({...node,openingHoursSpecification:{...spec,validFrom:"2026-12-01",validThrough:"2027-01-01"}}),params).fields.openingHoursSpecification[0].validThrough,"2027-01-01"));
test("non-schema context, wrong type, malformed JSON, plain prose not evidence",()=>{for(const h of [html({...node,"@context":"https://example.org"}),html({...node,"@type":"Restaurant"}),'<script type="application/ld+json">{</script>',"Open daily 9-17"])assert.equal(extractOfficialHours(h,params).reason,"identity_not_confirmed")});
test("incomplete binding and oversize fail closed",()=>{assert.equal(extractOfficialHours(html(node),{...params,expectedNames:[]}).reason,"missing_binding_or_oversize");assert.equal(extractOfficialHours("a".repeat(1000001),params).reason,"missing_binding_or_oversize")});

import {extractBargelloHours} from "./official-facts.mjs";
const binding={operator:"musei_del_bargello",qid:"Q860816",expectedName:"Orsanmichele",sourceUrl:"https://bargellomusei.it/en/museum/orsanmichele/"};
const week=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const row=(d,t)=>'<div class="box-orari my-1 row"><div class="day"><span>'+d+'</span></div><div class="col orario"><span>'+t+'</span></div></div>';
const bhtml=(rows=week.map(d=>row(d,d==="Monday"?"Closed":"08.30 <small>am</small> - 06.30 <small>pm</small>")))=>'<title>Orsanmichele | Musei del Bargello</title><h3 id="orari-title">Opening hours</h3>'+rows.join("")+'<p>Last entry 50 minutes before closing time.</p><h3 id="accessibilita-title">Accessibility</h3>';
test("Bargello adapter reads 7-day schedule and last entry, regular not guarantee",()=>{let r=extractBargelloHours(bhtml(),{binding});assert.equal(r.state,"source_evidence");assert.equal(r.fields.regularWeeklyHours[0].state,"closed");assert.equal(r.fields.regularWeeklyHours[1].closes,"18:30");assert.equal(r.fields.lastEntryMinutesBeforeClose,50);assert.equal(r.publicationAuthorized,false)});
test("Bargello rejects wrong URL/title and incomplete weeks",()=>{for(const h of [bhtml().replace("Orsanmichele |","Other Museum |"),bhtml(week.slice(0,5).map(d=>row(d,"Closed")))])assert.equal(extractBargelloHours(h,{binding}).state,"needs_review");assert.equal(extractBargelloHours(bhtml(),{binding:{...binding,sourceUrl:"https://evil.test/en/museum/orsanmichele/"}}).state,"needs_review")});
test("Bargello refuses invalid times and duplicate days",()=>{for(const days of [["Monday","Monday",...week.slice(2)],week]){const h=bhtml(days.map((d,i)=>row(d,i===2?"27.00 am - 3.00 pm":"Closed")));assert.equal(extractBargelloHours(h,{binding}).state,"needs_review")}});

import {permitsBargelloPilot} from "./official-facts.mjs";
test("robots gate follows exact wildcard rules and denies unsupported or blocked paths",()=>{
 const path="/en/museum/orsanmichele/";
 assert.equal(permitsBargelloPilot("User-agent: *\nDisallow: /wp-admin/\nSitemap: https://bargellomusei.it/sitemap.xml",path),true);
 for(const robots of ["User-agent: *\nDisallow: /en/","User-agent: *\nDisallow: /","User-agent: *\nDisallow: /*","User-agent: ITBMO\nDisallow: /","unexpected",""])assert.equal(permitsBargelloPilot(robots,path),false);
});
