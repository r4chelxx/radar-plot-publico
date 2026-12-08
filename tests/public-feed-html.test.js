'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {extractHtmlLeads}=require('../scripts/public-feed-html');

test('official HTML directory yields same-site relevant links as unverified leads',()=>{
 const leads=extractHtmlLeads({
  baseUrl:'https://pulitzercenter.org/opportunities/grants-fellowships',
  sourceName:'Pulitzer Center',
  html:'<a href="/global-reporting-grant">Global Reporting Grant</a><a href="https://other.example/grant">Investigative Journalism Prize</a><a href="/about">About our organization</a>'
 });
 assert.deepEqual(leads,[{
  url:'https://pulitzercenter.org/global-reporting-grant',
  title:'Global Reporting Grant',
  category:'uncategorized',
  sourceName:'Pulitzer Center'
 }]);
});
