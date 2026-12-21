local bill=require("../shared/games_fury_src_content_footwork").FOOTWORK_BILL
local J=require("../shared/js")
local feats=require("../shared/game_gear_feats")
local perks=require("../shared/game_gear_perks")
local hireCrew=require("../shared/game_gear_crew").hireCrew
local perkLevel=require("../shared/game_types_perk-ids").perkLevel
local gadgetPeriod=require("../shared/game_gear_gadgets").gadgetPeriod
local bribe=require("../shared/game_gear_loot").nextBribe
local finishTime=require("../shared/games_fury_src_ui_fury-stats").finishTime
local furyClock=require("../shared/game_clock").furyClock
local Deck={}

local function geometry(d)
    return d.w/2,d.h/2,math.min(706,d.w-18),math.min(696,d.h-16)
end
function Deck.folio(which,save)
    local count=if which=="gear" then perks.PERKS.length else feats.FEATS.length
    local known={}
    local ids=if which=="gear" then (if J.nilish(save.run) then J.new(0) else save.run.perks) else save.feats
    for _,id in J.iter(ids) do known[id]=true end
    return {size=count,owned=known,index=0,earned=feats.featsNamed(save.feats).length}
end
local function cover(self,d,time,x,y,w,h)
    local ledger=self.folio
    local collection=if self.screen=="gear" then perks.PERKS else feats.FEATS
    local row=collection[ledger.index]
    local owned=ledger.owned[row.id]
    local age=(time-self.since)*120
    local place=y-h*0.055
    local extent=math.min(w*0.32,h*0.242)
    if self.screen=="gear" then
        d:box(x,place,extent*1.09,extent*1.09,d.gold,102,1,7)
        d:box(x,place,extent*1.01,extent*1.01,d.ink,103,1,7)
        d:art("i/"..row.id,x,place,extent*0.94,extent*0.94,104,-3)
    else
        self.hero:pose(d,if owned then "victory" else "breathe",age,-1,x,place+extent*0.55,extent/211,103)
    end
    local badge=if self.screen=="gear" then (if owned then "EQUIPPED" else "GEAR PREVIEW")
        else (if owned then "EARNED" else "WANTED")
    d:words(badge,x,y-h*0.22,w-16,h*0.041,d.mint,113)
    d:words(row.name,x,y+h*0.13,w-22,h*0.071,d.gold,113)
    d:words(row.blurb,x,y+h*0.215,w-22,h*0.057,d.cream,113,"small")
end
function Deck.book(self,d,time)
    local x,y,w,h=geometry(d)
    local save=self.save
    local ledger=self.folio
    d:box(x,y,w,h,d.ink,100,0.95)
    local label=if self.screen=="gear" then "LOCKER" else "RAP SHEET"
    d:words(label,x,y-h*0.435,w*0.8,math.min(h*0.084,52),d.gold,102,nil,-2)
    local stats="Best "..save.best.."   ·   "..save.bestCombo.." combo   ·   "..save.kills.." yeeted"
    d:words(stats,x,y-h*0.337,w-20,math.min(h*0.051,22),d.cream,102,"small")
    local record="Cleared "..save.bestWorlds.."   ·   "..ledger.earned.." / "..feats.FEATS.length.." feats"
    d:words(record,x,y-h*0.285,w-20,math.min(h*0.041,20),d.rose,102,"small")
    cover(self,d,time,x,y,w,h)
    d:words((ledger.index+1).." / "..ledger.size,x,y+h*0.296,w/2,h*0.041,d.mint,104)
    local size=math.min(56,h*0.154)
    local base=y+h*0.408
    d:button("prev","<",x-w*0.345,base,w*0.236,size,d.cream,110)
    d:button("back","Back",x,base,w*0.395,size,d.gold,110)
    d:button("next",">",x+w*0.345,base,w*0.236,size,d.cream,110)
end
local function card(d,row,index,x,y,w,h)
    local key="pick"..index
    local offset=math.min(w*0.18,h-9,92)
    local textWidth=w-offset-26
    local selected=d.gamepad and d.selected==d.buttons+1
    d:join(key,x,y,w,h)
    d:box(x,y,w,h,if selected then 0xffffff else d.ink,104)
    d:box(x,y,w-6,h-6,if selected then d.gold else d.cream,105)
    d:art("i/"..row.id,x-w/2+offset*0.5+8,y,offset,offset,107)
    d:words(row.name,x+offset/2,y-h*0.17,textWidth,math.min(30,h*0.37),d.ink,109,nil,0,true)
    d:words(row.blurb,x+offset/2,y+h*0.184,textWidth,math.min(23,h*0.269),d.plum,109,"small",0,true)
end
local function prize(id,arrival)
    local level=perkLevel(arrival,id)
    if level==0 then return perks.perkDef(id) end
    local was=gadgetPeriod({id=id,level=level})
    local now=gadgetPeriod({id=id,level=level+1})
    return {id=id,name=perks.perkName(id,level+1),blurb="Recharge "..was.." → "..now.." beats"}
end
-- A redraw replaces the offer. Preview the next stop's free tier once without changing this run.
local function tickets(s)
    local arrival=J.slice(s.perks)
    local hire=hireCrew(arrival,s.stop+1)
    local receipt={offer=s.offer,cost=bribe(s)}
    if not J.nilish(hire) then
        receipt.free=perks.perkName(hire,perkLevel(arrival,hire)).." rides free."
    end
    for i,id in J.iter(s.offer) do receipt[i]=prize(id,arrival) end
    return receipt
end
function Deck.splits(d,s,x,y,w,h,z,center)
    local clock=furyClock(s)
    local gap=center or 0
    local column=(w-gap)*0.5-9
    local offset=(w+gap)*0.25
    local left,right=x-offset,x+offset
    local label=y+h*0.216
    local value=y+h*0.705
    d:words("Level",left,label,column,h*0.39,d.cream,z,"small")
    d:words(if clock.partial then "Run since update" else "Run",right,label,column,h*0.39,d.cream,z,"small")
    d:words(finishTime(clock.levelTicks),left,value,column,h*0.48,d.gold,z)
    d:words(finishTime(clock.runTicks),right,value,column,h*0.48,d.gold,z)
end
function Deck.pick(self,d)
    local x,y,w,h=geometry(d)
    local s=self.match.state
    local cards=s.offer
    d:box(x,y,w,h,d.ink,100,0.97)
    local label=if self.debut then x-w*0.26 else x
    if not self.prizes or self.prizes.offer~=cards then self.prizes=tickets(s) end
    d:words("CHOOSE ONE",label,y-h*0.424,if self.debut then w*0.45 else w-14,
        math.min(42,h*0.084),d.gold,102,nil,-2)
    local space=if self.prizes.free then math.clamp(h*0.058,16,27) else 0
    local band=math.clamp(h*0.109,31,57)
    Deck.splits(d,s,x,y-h*0.35,w,band,102)
    local top=y-h*0.35+space+band
    if self.prizes.free then
        d:words(self.prizes.free,x,top-space/2,w-16,space-3,d.mint,102,"small")
    end
    local stride=(h*0.672-space-band)/cards.length
    for i=0,cards.length-1 do
        card(d,self.prizes[i],i,x,top+stride*(i+0.5),w-13,stride-3)
    end
    local cost=self.prizes.cost
    local b=y+0.409*h
    local x2=x+w*0.14
    d:words("$"..s.tally.coins,x-w*0.347,b,w*0.233,h*0.074,d.gold,106)
    if not J.nilish(cost) and s.tally.coins>=cost.cost then
        d:button("reroll","Reroll   $"..cost.cost,x2,b,w*0.65,math.min(61,h*0.14),d.rose,109)
    else
        local text=if J.nilish(cost) then "All cards dealt" else "Reroll needs $"..cost.cost
        d:words(text,x2,b,w*0.65,math.min(22,h*0.078),d.cream,106,"small")
    end
    if self.debut then
        local move=bill[self.book.order[self.opening]]
        d:button("details","New POWER · Details",x+w*0.228,y-h*0.425,w*0.52,h*0.136,d.mint,109,move.name)
    end
end
return Deck
