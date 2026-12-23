// Access rules that no agency publishes as a live feed. People review these by hand against the linked pages.
// Change "reviewed" only after checking every entry. After "reviewBy" the atlas asks visitors to confirm the rules.
const Access={
 reviewed:'2026-12-19',reviewBy:'2027-03-15',
 // The odd and even day rules for dogs and bikes are shown for dates in this range.
 usual:['2026-02-04','2036-12-31'],
 fees:{car:'$5',senior:'$3',annual:'$50',annualSenior:'$30'},
 booth:[['Winter','10 am – 6 pm'],['Summer','10 am – 10 pm']],
 // Dated orders and announcements, first and last day included. "source" is a key of links in app.js.
 // "posted" is the date on the notice itself, when it has one.
 periods:[
  {kind:'closed',from:'2025-05-01',to:'2025-12-14',source:'order',road:'Upper area closure order',
   info:'The 2025–26 order covered the upper road, designated sites and parts of trails, including foot and bike traffic. Check the order map for limits.'},
  {kind:'closed',from:'2026-03-16',to:'2026-12-14',source:'order',road:'Upper area closure order',
   info:'The 2025–26 order covered the upper road, designated sites and parts of trails, including foot and bike traffic. Check the order map for limits.'},
  {kind:'announced',posted:'2026-12-04',from:'2026-12-15',to:'2027-03-15',source:'winter',road:'Winter Gate closed to vehicles',
   info:'The county announced nonmotorized access above Maple Grove from Dec 15, 2026. Grooming depends on snow. Check for new orders before leaving.'},
  {kind:'works',from:'2027-03-16',to:'2027-09-30',source:'project',road:'Upper road works expected',
   info:'The county scheduled work after snowmelt in 2027. No firm dates in this edition. Check for closures affecting drivers, walkers and riders.'}
 ]
}
const accessPeriod=d=>Access.periods.find(p=>p.from<=d&&d<=p.to)
const rulesOverdue=()=>today()>Access.reviewBy
const plainDate=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'})
