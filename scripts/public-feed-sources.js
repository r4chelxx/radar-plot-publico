'use strict';
const feeds=[
 {name:'GIJN',url:'https://gijn.org/feed/',fallback:'https://gijn.org/'},
 {name:'Data Is Plural',url:'https://www.data-is-plural.com/feed.xml'},
 {name:'Nieman Lab',url:'https://www.niemanlab.org/feed/'},
 {name:'The Fix Media',url:'https://thefix.media/feed/',fallback:'https://thefix.media/'},
 // GIJN's Saved Links page exposes a first-party RSS feed with current calls
 // and resources; it does not replace direct review of each linked item.
 {name:'GIJN Saved Links',url:'https://gijn.org/rounduplink/feed/'},
 // The official opportunity directory is accessible when the Pulitzer Center
 // feed endpoint is absent; links remain unverified leads for primary review.
 {name:'Pulitzer Center',url:'https://pulitzercenter.org/opportunities/grants-fellowships',mode:'official-html-directory'},
 // Opportunity Desk blocks the HTML listing for automated fetches; its official
 // WordPress RSS endpoint provides item links for downstream primary-source review.
 {name:'Opportunity Desk',url:'https://opportunitydesk.org/feed/'}
];
module.exports={feeds};
