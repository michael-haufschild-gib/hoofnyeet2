local bill=require("../shared/games_fury_src_content_footwork").FOOTWORK_BILL
local rampage=require("../shared/game_combat_slay").rampage
local T=require("../shared/game_tuning")
local J=require("../shared/js")
local retry=require("../shared/game_retry")
local charge=require("../shared/game_combat_charge")
local special=require("../shared/game_types_special")
local venue=require("../shared/game_content_venues")
local realms=require("../shared/game_content_realms")
local Records=require("../shared/games_fury_src_progress")
local Wing=require("./Pony")
local Field=require("./Field")
local Wreck=require("./Wreck")
local Impact=require("./Impact")
local Company=require("./Company")
local Deck=require("./Deck")
local Stage={}
Stage.__index=Stage
local controlLabels={L="HOOF",R="YEET",P="POWER",S="SPECIAL"}
local keys={"L","P","S","R"}
local defaults={actors=32,loot=20,popups=28,effects=32}

function Stage.new(data,clips,caps,shows)
    return setmetatable({
        pony=Wing.new(data,clips),demo=Wreck.new(data,clips),field=Field.new(),
        show=Company.new(shows),impact=Impact.new(caps or defaults),held={},last=-500,
    },Stage)
end
function Stage:event(s,ev,save)
    if ev.type=="phase" and ev.phase=="demolition" then
        self.demo:reset()
        self.best=if self.free then nil else Records.demolitionBest(save,s.demolition)
    end
    self.field:event(ev)
    if ev.type=="kick" and ev.demolition then
        self.demo:hit(s,ev)
        return
    end
    self.pony:event(s,ev)
    local carried=self.show:event(s,ev,self.field.members)
    self.impact:event(s,ev,carried)
    if ev.type=="switchTricks" then
        self.switched=s.step
        self.waiting=ev.code
    end
    if ev.type=="hurt" then self.last=s.step self.fan=ev.fan end
    if ev.type=="rank" then self.rank=ev.grade end
end
local function backdrop(d,id,time,height,floor,k)
    local rect=d.library.index[id]
    local w=math.max(d.w+28,height*rect[4]/rect[5])
    local h=w*rect[5]/rect[4]
    local x=d.w/2
    d:art(id,x+12*math.sin(time*0.19),height/2,w,h,2)
    d:box(x,(floor+d.h)/2,d.w,d.h-floor,0x75433d,3)
    d:box(x,floor+5,d.w,11,0x351d2e,4)
    d:box(x,floor,d.w,6,0xf2b75c,5)
    local gap=math.max(55,109*k)
    for i=-1,math.min(15,math.ceil(d.w/gap)) do
        d:box(i*gap+gap/2,floor+21,3,26,0x532f32,5,1,22)
    end
end
Stage.backdrop=backdrop
local function rage(d,s)
    if rampage(s) then return "RAMPAGE!" end
    if s.meter.armed then return string.upper(s.meter.weapon).."  READY" end
    return "RAGE  "..math.floor(100*s.meter.rage).."%"
end
-- Keep a single moving edge in the next tooth, including ten-part fills at level 200.
local function grin(d,pad,count,cost,dark)
    local n=special.SPECIAL_TEETH
    local pitch=math.min((pad.w-9)/n,math.clamp(pad.h*0.24,13,24))
    local width=pitch-2
    local height=math.clamp(math.floor(pad.h*0.15),5,15)
    local full=if dark then d.ink else d.cream
    local empty=if dark then 0xbb8f7d else 0x84668e
    local parts=cost/n
    for i=0,n-1 do
        local offset=i-(n-1)/2
        local x=pad.x+pad.w/2+offset*pitch
        local y=pad.y+5.5+height/2-offset*offset*0.18
        local tilt=-offset*3
        local part=count-i*parts
        d:box(x,y,width,height,if part>=parts then full else empty,86,1,tilt)
        if part>0 and part<parts then
            local earned=width*part/parts
            local gap=(width-earned)/2
            local angle=math.rad(tilt)
            d:box(x-math.cos(angle)*gap,y-math.sin(angle)*gap,earned,height,full,87,1,tilt)
        end
    end
    return height+4
end
local function pads(self,d,s,layout)
    local count=charge.specialCharge(s)
    local ready=charge.specialReady(s)
    for _,key in ipairs(keys) do
        local pad=layout.pads[key]
        if pad.w==0 then continue end
        local specialKey=key=="S"
        local face=if key=="P" then d.rose elseif specialKey then (if ready then d.gold else d.plum) else d.mint
        local sub=self.field.warnings[key]
        local inset
        if specialKey then
            local cost=special.specialCost(s.stop)
            inset=grin(d,pad,count,cost,ready or self.held[key])
            sub=if ready then string.upper(charge.nextSpecial(s)) else count.." / "..cost
        elseif key=="P" then sub=rage(d,s)
        elseif sub then face=if sub=="WAIT" then d.rose else d.gold end
        d:button(key,controlLabels[key],pad.x+pad.w/2,pad.y+pad.h/2,pad.w,pad.h,face,82,sub,self.held[key],inset)
    end
end
local function hud(self,d,s,layout,k)
    local w=math.min(770,d.w-62)
    local x=w/2+5
    local size=math.clamp(layout.ui*22,15,28)
    d:box(x,23,w,38,d.ink,74,0.91)
    d:words("LV "..(s.stop+1),x-w*0.38,23,w*0.2,size,d.gold,75)
    d:words(tostring(s.tally.score),x-w*0.11,21,w*0.28,size*1.14,d.cream,75)
    d:words("x"..s.tally.combo,x+w*0.15,23,w*0.18,size,d.mint,75)
    d:words("$"..s.tally.coins,x+w*0.37,23,w*0.21,size,d.gold,75)
    if s.meter.special and s.meter.special.footwork then
        local code=s.meter.special.footwork.code
        d:words(bill[code].name,d.w/2,64,d.w*0.63,21,d.gold,76)
    elseif self.fan and s.step-self.last<120 and (s.phase=="wave" or s.phase=="boss") then
        d:words("FAN SAVE",d.w/2,62,math.min(172,d.w-20),21,d.mint,76)
    elseif self.switched and s.step-self.switched<131 then
        local message="SWITCH TRICKS"
        if s.meter.resting then
            for _,move in J.iter(s.meter.resting) do
                if move.code==self.waiting then message..="   "..math.ceil(move.ticks*T.STEP).."s" end
            end
        end
        d:words(message,d.w/2,64,d.w*0.68,21,d.gold,76)
    elseif rampage(s) then
        d:words("RAMPAGE!",d.w/2,63,208,27,d.gold,76,nil,-4)
    elseif s.phase=="boss" and self.billed then
        d:words(self.billed.name,d.w/2,62,d.w*0.63,21,d.cream,76)
    end
    if s.phase~="pick" and s.phase~="dead" then pads(self,d,s,layout) end
end
local function vignette(self,d,s,play)
    local hit=math.max(0,1-(s.step-self.last)/93)
    local base=if s.pony.hearts<=1 then 0.52 else 0
    local strength=math.max(base,hit*0.78)
    if strength<=0 then return end
    local width=math.min(d.w,play)*0.015
    for i=0,2 do
        local x=width*(0.5+i)
        local alpha=strength*(1-i*0.35)
        d:box(x,play/2,width,play,0xbd1828,60,alpha)
        d:box(d.w-x,play/2,width,play,0xbd1828,60,alpha)
        d:box(d.w/2,x,d.w,width,0xbd1828,60,alpha)
        d:box(d.w/2,play-x,d.w,width,0xbd1828,60,alpha)
    end
end
local function announcement(self,d,s,floor)
    local center=d.w/2
    local num=retry.retryNumber(s)
    local label=nil
    local subtitle=nil
    if not J.nilish(num) then
        label=if num==0 then "GO!" else tostring(num)
    elseif s.phase=="intro" then
        label=self.venue.title
        subtitle="LEVEL "..(s.stop+1)
    elseif s.phase=="clear" then
        label="GRADE "..(self.rank or s.rank or "A")
        subtitle="LEVEL CLEAR"
    elseif s.phase=="travel" then
        label=venue.venueAt(s.route,s.stop+1).title
        subtitle="NEXT STOP"
    elseif s.phase=="wave" and s.stop==0 and s.wave==0 and not s.meter.armed and not rampage(s) then
        if s.tutorial=="hints" and s.tally.hits<2 then label="HOOF LEFT    YEET RIGHT"
        elseif s.tutorial==true and s.tally.hits==0 then label="Kick when they reach the posts"
        elseif s.tally.hits==2 then label=special.specialCost(s.stop).." HITS = SPECIAL" end
    end
    if not label then return end
    local size=math.clamp(floor*0.104,20,46)
    if not J.nilish(num) then size*=1.55 end
    local width=math.min(d.w*0.87,640)
    local y=floor*0.35+12
    if subtitle then d:words(subtitle,center,y-size*0.79,width,math.min(19,size*0.65),d.cream,65) end
    d:words(label,center,y,width,size,d.gold,66,nil,-3)
    if s.phase=="clear" then
        local band=math.clamp(floor*0.11,31,51)
        local top=y+size*0.68
        d:box(center,top+band*0.5,width,band+3,d.ink,67,0.94)
        Deck.splits(d,s,center,top,width,band,68)
    end
end
function Stage:draw(d,s,time,layout)
    if self.stop~=s.stop then
        self.stop=s.stop
        self.venue=venue.venueAt(s.route,s.stop)
        self.billed=realms.bossAt(s.route,s.stop)
    end
    local w,h=d.w,layout.play
    local floor=if layout.portrait then h*0.85 else math.min(h*0.78,layout.pads.L.y-24)
    local k=math.min(w/548,math.max(0.34,(floor-35)/346),1.62)
    local x=w/2
    local tick=time/T.STEP
    local sky=if s.phase=="demolition" then venue.venueAt(s.route,s.stop-1) else self.venue
    backdrop(d,"w/"..sky.level,time,h,floor,k)
    if s.phase=="demolition" then
        self.demo:draw(d,s,time,layout,floor,self.best,self.held)
    else
        self.field:draw(d,s,time,x,floor,k)
        d:box(x,floor,k*128,k*8,d.ink,14,0.52)
        self.show:draw(d,s,math.max(s.step,tick),x,floor,k,h,self.field.members)
        self.pony:draw(d,s,tick,x,floor,k,27)
        vignette(self,d,s,h)
        announcement(self,d,s,floor)
        hud(self,d,s,layout,k)
    end
    if s.phase~="pick" and s.phase~="dead" then d:button("pause","II",d.w-26,25,44,42,d.cream,85) end
    if s.phase~="demolition" then self.impact:draw(d,tick,x,floor,k) end
end
return Stage
