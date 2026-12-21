local Roster=require("../shared/game_content_roster")
local commandTarget=require("../shared/game_combat_perform").commandTarget
local score=require("../shared/game_types_command").commandShow
local Performance={}
Performance.__index=Performance

function Performance.new(clips)
    return setmetatable({clips=clips,actors={},requests={}},Performance)
end
function Performance:stop()
    self.code=nil
    self.struck=false
    self.frame=nil
    self.move,self.lastHit,self.anchor,self.lead=nil,nil,nil,nil
    table.clear(self.requests)
    table.clear(self.actors)
end
function Performance:start(code,tick)
    self:stop()
    self.code=code
    self.origin=tick
    self.frame=1
    self.script=score(code)
end
function Performance:event(s,ev,body)
    if ev.type=="special" and ev.stage=="fire" then
        if ev.footwork then self:start(ev.footwork.code,s.step) end
    end
    if not self.code then return false end
    if ev.type=="phase" and (ev.phase=="dead" or ev.phase=="pick" or ev.phase=="travel") then
        self:stop()
        return false
    end
    local clip=self.clips and self.clips[self.code]
    if not clip then return false end
    local note=ev.footwork
    if ev.type=="hit" and note and note.code==self.code then
        self.struck=true
        self.lastHit=s.step
        local id="guest/"..note.strike.."/"..note.order
        if not clip.seats[id] then return false end
        local row={uid=ev.uid,id=id,x=if body then body.x else ev.x,y=if body then body.y else ev.y,
            tick=s.step,tall=body and body.tall}
        self.requests[ev.uid]=row
        if note.order==0 then self.anchor=row end
    elseif ev.type=="kill" and ev.cause=="special" then
        local row=self.requests[ev.uid]
        if not row or row.tick~=s.step then return false end
        self.requests[ev.uid]=nil
        if ev.kind=="boss" or ev.kind=="pinata" then return false end
        row.key="a/"..ev.actor
        row.tall=row.tall or Roster.actorDef(ev.actor).h
        self.actors[row.id]=row
        return true
    end
    return false
end
-- Read the live simulation's actual next target, never an invented opponent.
function Performance:follow(s,members)
    self.lead=nil
    local move=self.move
    if not move or not move.footwork or move.caught.length==self.script.limit then return end
    local strikes=self.script.strikes
    local age=s.step-self.origin
    for i=0,strikes.length-1 do
        local blow=strikes[i]
        if blow.tick<=age then continue end
        if blow.tick-age>40 or blow.count=="all" then return end
        local target=commandTarget(s,move,blow,move.footwork)
        if not target then return end
        local point=members[target.uid]
        if not point then return end
        self.lead,self.nextSeat=point,self.clips[self.code].leads[i+1]
        return
    end
end
local function place(self,clip,age)
    local target=self.anchor
    local seat=target and clip.seats[target.id]
    local weight=if seat then math.clamp(1-(age-seat[3])/29,0,1)^2 else 0
    if self.lead and self.nextSeat then
        local ahead=math.clamp(1-(self.nextSeat[3]-age)/40,0,1)
        if ahead>weight then target,seat,weight=self.lead,self.nextSeat,ahead end
    end
    self.dx,self.dy=0,0
    if not seat or weight==0 then return end
    local aimX=self.x+target.x*self.k
    local aimY=self.floor-(target.y+(target.tall or 72)/2)*self.k
    self.dx=(aimX-self.originX-seat[4]*4*self.scale)*weight
    self.dy=(aimY-self.originY-seat[5]*4*self.scale)*weight
end
local function drawPart(self,d,clip,c,age,practice)
    local info=clip.labels[c[1]]
    local id=info.key
    local x=self.originX+c[2]*self.scale
    local y=self.originY+c[3]*self.scale
    local w,h=c[4]*self.scale,c[5]*self.scale
    if info.seat then
        local actor=self.actors[info.seat]
        if not practice and not actor then return end
        id=info.flip..(if actor then actor.key else "a/sheep")
        if actor then
            local seat=clip.seats[info.seat]
            local pull=math.max(0,1-(age-seat[3])/29)^2
            x+=(self.x+actor.x*self.k-self.originX-seat[4]*4*self.scale)*pull
            y+=(self.floor-(actor.y+actor.tall/2)*self.k-self.originY-seat[5]*4*self.scale)*pull
            local factor=1+(actor.tall*self.k/(seat[6]*4*self.scale)-1)*pull
            w*=factor
            h*=factor
        end
    elseif not practice then
        x+=self.dx
        y+=self.dy
    end
    if not id then return end
    local row=d:art(id,x,y,w,h,self.depth or 59,c[6]/4,c[7],c[8]/255)
    if row and c[9] then row.crop=c end
end
local function medal(self,d,pose)
    local x=self.originX+pose[1]*self.scale
    local y=self.originY+pose[2]*self.scale
    local w=pose[3]*self.scale
    local angle=pose[4]/4
    local turn=math.rad(angle)
    local dx,dy=math.sin(turn),math.cos(turn)
    for side=-1,1,2 do
        local left=side*0.16
        d:box(x+w*(left*dy+0.49*dx),y+w*(left*dx-0.49*dy),w*0.26,w*0.45,
            0x3479de,60,1,angle+side*22)
    end
    d:box(x,y,w*0.77,w*0.77,d.ink,61,1,angle+45)
    d:box(x,y,w*0.69,w*0.69,d.gold,62,1,angle+45)
    d:words("★",x,y,w*0.74,w*0.65,d.cream,63,nil,angle)
end
function Performance:draw(d,tick,x,floor,k,play,practice,top)
    if not self.code then return false end
    local clip=self.clips and self.clips[self.code]
    if not clip then return false end
    local age=tick-self.origin
    if age>=clip.finish then self:stop() return false end
    local frames=clip.frames
    while frames[self.frame+1] and frames[self.frame+1][1]<=age do self.frame+=1 end
    while self.frame>1 and frames[self.frame][1]>age do self.frame-=1 end
    local size=math.min(d.w/600,play/500)
    self.scale=size/4
    self.originX=x-size*300
    self.originY=(top or 0)+play*0.5-size*250
    self.x,self.floor,self.k=x,floor,k
    if not practice then
        self.originY=floor-380*size
        place(self,clip,age)
    end
    local frame=frames[self.frame]
    local variant=frame[3]
    local scored=practice or self.struck
    local items=if variant and not scored and variant.empty then variant.empty else frame[2]
    for _,item in ipairs(items) do drawPart(self,d,clip,item,age,practice) end
    if variant and scored and variant.gold then medal(self,d,variant.gold) end
    return true
end
function Performance:pose(performer,d,at,x,floor,k,z,aim)
    if not self.code or not self.clips or not self.clips[self.code] then return false end
    local age=at-self.origin
    local side=aim
    local track="taunt"
    local step=math.max(0,age)
    local show=self.script
    for i=0,show.strikes.length-1 do
        local strike=show.strikes[i]
        local lead=age-strike.tick
        if lead>=-11 and lead<=29 then
            local lane=-self.clips[self.code].side*strike.side
            if lane~=0 then side=lane end
            track=if lane==0 then "splits_scissors" elseif lane<0 then "buck_hoof" else "yeetBuck_yeet"
            step=lead+11
            break
        end
    end
    if age>show.ticks+11 then track="victory" step=age-show.ticks-11 end
    performer:pose(d,track,step,side,x,floor,k,z)
    return true
end
return Performance
