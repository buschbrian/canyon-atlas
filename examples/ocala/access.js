// Access rules that no agency publishes as a live feed. Add each one with its dates and official link.
const Access={reviewed:'',reviewBy:'',usual:['',''],fees:{},booth:[],
 links:{},
 periods:[]}
const accessPeriod=d=>Access.periods.find(p=>p.from<=d&&d<=p.to)
const rulesOverdue=()=>!Access.reviewBy||today()>Access.reviewBy
const plainDate=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'})
