local bill=require("../shared/games_fury_src_content_footwork").FOOTWORK_BILL
local J=require("../shared/js")
local book=require("../shared/game_footwork").FOOTWORK
local R=require("../shared/games_fury_src_ui_moves_rehearsal")
local advice=require("../shared/games_fury_src_ui_moves_receipt")
local keys=require("../shared/games_fury_src_save_keyboard").FACTORY_KEYS
local moves=require("../shared/game_footwork")
local Performance=require("./Performance")
local T=require("../shared/game_tuning")
local rest=require("../shared/game_types_footwork").commandRestTicks
local Lesson={}
Lesson.__index=Lesson

local function reset(self,mode,now)
    self.figure=book[self.index]
    self.boxes=R.moveStrip(self.figure)
    self.intro=advice.BOOK_HINTS[self.figure.code]
    self.reach=R.moveTargets(self.figure).label
    self.fingers.clear()
    self.round=if mode=="watch" then {mode=mode,start=R.practiceTick(now*1000),slot=0} else {mode="ready"}
    self.playback=nil
    self.shown=false
    self.performance:stop()
    self.last=nil
    self.since=now
end
function Lesson.new(stop,now,shows,limit,cover,preview)
    local index=if preview then limit-1 elseif cover then cover.at else 0
    local self=setmetatable({index=index,cover=cover,fingers=R.PracticeFingers()},Lesson)
    self.rhythm="No SPECIAL spent   ·   "..math.round(T.STEP*rest(stop or 0)).."s to recharge"
    self.shows,self.limit,self.preview=shows,limit,preview
    self.performance=Performance.new(shows and shows.clips)
    reset(self,nil,now)
    return self
end
local function showing(self)
    self.fingers.clear()
    self.shown=true
    self.frozen=nil
    self.playback="loading"
end
function Lesson:command(key,now)
    if key=="skip" then self.performance:stop() self.playback=nil return end
    if key=="freeze" and self.playback=="playing" then
        if self.frozen then
            self.first+=now-self.frozen
            self.frozen=nil
        else self.frozen=now end
        return
    end
    if key=="reel" and self.preview then
        self.preview=if self.preview=="Stop" then "Replay" else "Stop"
        self.first=now
        return
    end
    if key=="watch" and self.shown then showing(self) return end
    if key=="learn" then self.preview=nil end
    if key=="next" then self.index=(self.index+1)%self.limit end
    if key=="prev" then self.index=(self.index-1)%self.limit end
    reset(self,key,now)
end
function Lesson:down(id,key,now,device)
    if self.preview or self.playback then return end
    local edge=self.fingers.down(id,key,now*1000,device)
    if J.nilish(edge) then return end
    local take=R.practicePress(self.figure,self.round,edge)
    if take==self.round then return end
    self.round=take
    if take.mode=="play" and take.call.kind=="next" and take.tape.length==1 then
        self.fingers.restart(id,key,now*1000)
    end
    self.last=key
    self.since=now
end
local function abandon(self)
    local round=self.round
    if round.mode=="solo" or (round.mode=="play" and round.call.kind=="next") then self.round={mode="ready"} end
end
function Lesson:up(id,cancelled)
    if cancelled then
        if self.fingers.cancel(id) then abandon(self) end
    else self.fingers.up(id) end
end
function Lesson:clear()
    self.fingers.clear()
    abandon(self)
end

local buttons={"L","P","S","R"}
local controller={L="LB / L1",P="LT / L2",S="A / ✕",R="RB / R1"}
local function stripCell(d,box,round,touch,x,y,width,height)
    local pads=R.MOVE_CALLS[box.key].pads
    local printed=R.pressedSigns(round,box.first,box["end"],if touch then "touch" else nil)
    local receipt=if printed=="" then 0 else height*0.46
    local top=height-receipt-2
    local w=width-5
    if pads.length==0 then
        d:words(if touch then "–" else "·",x,y,w,height*0.42,d.ink,104,nil,0,true)
    else
        local h=top/pads.length
        for i,key in J.iter(pads) do
            local label=if touch then R.actionSymbol(key,"touch") else R.MOVE_CALLS[key].arrow
            local pos=y-height/2+1+(i+0.5)*h
            d:words(label,x,pos,w,h,d.ink,104,nil,0,true)
        end
    end
    if receipt>0 then
        d:words(printed,x,y+height/2-receipt/2-1,w,receipt,d.plum,104,nil,0,true)
    end
end
local function strips(self,d,y,height,touch)
    local count=self.boxes.length
    local width=math.min(d.w-18,700)
    local rows=if touch then math.ceil(count/math.max(1,math.floor(width/40))) else 1
    local columns=math.ceil(count/rows)
    local size=width/columns
    local step=height/rows
    for index,box in J.iter(self.boxes) do
        local active=self.round.mode=="ready" and index==0 or self.round.slot==index
        local x=d.w/2-width/2+(index%columns+0.5)*size
        local center=y-height/2+(math.floor(index/columns)+0.5)*step
        d:box(x,center,size-3,step-2,if active then d.gold else d.cream,103)
        stripCell(d,box,self.round,touch,x,center,size,step-2)
    end
end
local function mascot(self,d,hero,time,h)
    local earned=R.earnedSide(self.figure,self.round)
    local key=self.last
    if self.round.mode=="watch" then
        local box=self.boxes[self.round.slot]
        if box and box.key~="-" then key=box.key end
    end
    local age=(time-self.since)*120
    local clip="breathe"
    if not J.nilish(earned) then clip="victory"
    elseif self.round.mode=="watch" then
        age=math.max(0,(time-self.since)*120-self.round.slot*18)
        if key then clip=if #key==2 then "splits_scissors" else "buck_hoof" end
    elseif key and age<35 then clip="buck_hoof" end
    local side=if key=="R" or key=="S" then 1 else -1
    hero:pose(d,clip,age,side,d.w/2,h*0.334,math.min(0.61,h/1170),103)
end
local function title(self,d,time,area,hero)
    local width=math.min(d.w-12,760)
    local x=d.w/2
    local h=math.min(52,area*0.165)
    local move=bill[self.figure.code]
    d:button("back","Back",x-width*0.431,5+h/2,width*0.138,h,d.cream,107)
    if self.limit>1 then
        d:button("prev","<",x-width*0.295,5+h/2,width*0.108,h,d.rose,107)
        d:button("next",">",x+width*0.435,5+h/2,width*0.13,h,d.rose,107)
    end
    d:words(move.name,x+width*0.06,5+h*0.33,width*0.56,h*0.59,d.gold,104)
    local progress=(self.index+1).." / "..self.limit.."   ·   "..moves.PRESS_MS.." ms   ·   Pairs "..moves.CHORD_MS.." ms"
    d:words(progress,x+width*0.06,6+h*0.85,width*0.55,h*0.34,d.cream,104,"small")
    if area>370 then mascot(self,d,hero,time,area) end
    local caption=if self.round.mode=="ready" then self.reach else move.payoff
    local y=area*(if area<=370 then 0.26 else 0.348)
    if self.cover then
        local note=self.cover.rows[self.index]
        local top=5+h
        local gap=math.min(area*0.36-top,52)
        local ink=if note.kind=="fresh" then d.gold elseif note.kind=="rest" then d.rose else d.cream
        d:words(note.label,x,top+gap*0.25,width-8,math.min(19,gap*0.4),ink,111,"small")
        if area<=370 then y=top+gap*0.75 end
    end
    d:words(caption,x,y,width-8,math.min(20,area*0.065),d.mint,111,"small")
end
local function replay(self,d,time,hero)
    local board=self.shows
    local code=self.figure.code
    local w,h=d.w,d.h
    local center=w/2
    local play=h-66
    local floor=play*0.83
    d:box(center,h*0.5,w,h,d.ink,1)
    d:box(center,play*0.5,w,play,d.plum,2)
    d:box(center,floor,w,4,d.gold,3)
    d:words(bill[code].name,center,28,w*0.8,math.min(37,h*0.07),d.gold,75,nil,-3)
    if self.playback=="loading" and board.clips[code] and board.ready==code then
        self.performance:start(code,0)
        self.playback="playing"
        self.first=time
    end
    if self.playback=="playing" then
        local at=((self.frozen or time)-self.first)*120
        local k=math.min(w/556,play/400,1.39)
        self.performance:pose(hero,d,at,center,floor,k,27,self.figure.side)
        if not self.performance:draw(d,at,center,floor,k,play,true) then self.playback=nil end
    elseif board.blocked then
        d:words("Art unavailable",center,play*0.38,w*0.8,25,d.cream,80)
        d:button("reload","Retry artwork",center,play*0.62,math.min(332,w-25),50,d.gold,88)
    else
        d:words("Preparing the stage",center,play*0.48,w*0.8,25,d.mint,80)
    end
    local width=math.min(614,w-15)
    if self.playback=="playing" then
        d:button("freeze",if self.frozen then "Resume" else "Pause",center-width/4,h-34,width*0.48,50,d.mint,88)
        d:button("skip","Skip",center+width/4,h-34,width*0.48,50,d.cream,88)
    else d:button("skip","Skip",center,h-34,math.min(332,w-25),50,d.cream,88) end
end
local function clip(self,d,time,hero,top,h)
    local code=self.figure.code
    if self.shows.ready~=code or not self.shows.clips[code] then
        local label=if self.shows.blocked then "Art unavailable" else "Preparing preview"
        d:words(label,d.w/2,top+h/2,d.w-14,math.min(28,h*0.27),d.cream,85)
        return false
    end
    local show=self.performance
    if not show.code then
        show:start(code,0)
        self.first=time
    end
    local tick=(time-self.first)*120
    if self.preview=="Stop" and tick>=self.shows.clips[code].finish then self.preview="Replay" end
    if self.preview~="Stop" then tick=show.script.ticks-1 end
    local k=math.min(d.w/556,h/400,1.39)
    local floor=top+h*0.83
    d:box(d.w/2,floor,d.w,4,d.gold,3)
    show:pose(hero,d,tick,d.w/2,floor,k,27,self.figure.side)
    return show:draw(d,tick,d.w/2,floor,k,h,true,top)
end
local function details(self,d,time,hero,touch)
    local width=math.min(d.w-16,680)
    local x,h=d.w/2,d.h
    local move=bill[self.figure.code]
    local top=math.min(h*0.145,95)
    local height=math.min(58,math.max(38,h*0.12))
    local text=math.min(70,h*0.13)
    local strip=math.min(71,math.max(33,h*0.135))
    local bottom=h-height-text-strip-14
    d:box(x,h/2,d.w,h,d.plum,1)
    local ready=clip(self,d,time,hero,top,bottom-top)
    d:box(x,top/2,d.w,top,d.ink,94)
    d:box(x,(bottom+h)/2,d.w,h-bottom,d.ink,94)
    d:words("NEW POWER   ·   "..self.limit,x,top*0.233,width,top*0.319,d.mint,103)
    d:words(move.name,x,top*0.684,width,top*0.495,d.gold,103)
    d:words(self.reach,x,bottom+text*0.19,width,text*0.36,d.mint,103,"small")
    d:words(move.payoff,x,bottom+text*0.55,width,text*0.34,d.cream,103,"small")
    strips(self,d,bottom+text*0.73+strip*0.5,strip-3,touch)
    d:words(self.rhythm,x,bottom+text*0.88+strip,width,text*0.27,d.gold,103,"small")
    local y=h-height/2-7
    d:button("back","Back",x-width/3,y,width*0.307,height,d.cream,106)
    if ready then d:button("reel",self.preview,x,y,width*0.307,height,d.mint,106)
    elseif self.shows.blocked then d:button("reload","Retry",x,y,width*0.307,height,d.mint,106) end
    d:button("learn","Practice",x+width/3,y,width*0.307,height,d.gold,106)
end
function Lesson:draw(d,layout,time,hero,device)
    local touch=device=="mobile"
    if self.preview then details(self,d,time,hero,touch) return end
    local t=R.practiceTick(time*1000)
    self.round=R.advancePractice(self.figure,self.round,t)
    if self.shows and not self.shown and not J.nilish(R.earnedSide(self.figure,self.round)) then
        showing(self)
    end
    if self.playback then replay(self,d,time,hero) return end
    local area=layout.pads.L.y-6
    local width=math.min(d.w-12,680)
    local x=d.w/2
    d:box(x,d.h/2,d.w,d.h,d.ink,101)
    title(self,d,time,area,hero)
    strips(self,d,area*0.49,math.min(area*0.26,105),touch)
    if self.promptTurn~=self.round or self.promptTouch~=touch then
        self.promptTurn,self.promptTouch=self.round,touch
        self.prompt=advice.moveReceipt(self.figure,self.round,if touch then "touch" else keys,self.intro,self.boxes)
    end
    d:words(self.prompt,x,area*0.702,width-10,
        math.min(area*0.091,28),d.cream,104)
    local h=math.min(51,area*0.186)
    local cell=width/2
    local left=x-width/2+cell/2
    local y=area-h/2
    local slot=cell*0.94
    d:button("watch",if self.shown then "Replay" else "Watch",left,y,slot,h,d.mint,106)
    d:button("reset","Reset",left+cell,y,slot,h,d.rose,106)
    for _,key in ipairs(buttons) do
        local b=layout.pads[key]
        local active=self.last==key and time-self.since<0.11
        local sub=if touch then nil elseif device=="gamepad" then controller[key] else R.MOVE_CALLS[key].arrow
        d:button(key,R.MOVE_CALLS[key].name,b.x+b.w/2,b.y+b.h/2,b.w,b.h,
            if key=="P" or key=="S" then d.gold else d.mint,110,sub,active)
    end
end
return Lesson
