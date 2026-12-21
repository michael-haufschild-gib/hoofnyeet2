local rampage=require("../shared/game_combat_slay").rampage
local attacks=require("../shared/games_fury_src_view_pony_attacks")
local strike=require("../shared/games_fury_src_view_pony_strike")
local tuning=require("../shared/game_tuning")
local Wing={}
Wing.__index=Wing

function Wing.new(data,clips)
    return setmetatable({data=data,clips=clips,when=-100,act="",side=-1,faceAt=-100,
        hurt=-100,hoofX=0,hoofY=0,hatX=0,hatY=0,cheer=-1000},Wing)
end
function Wing:event(s,ev)
    if ev.type=="hurt" then self.hurt=s.step end
    if ev.type=="combo" then self.cheer=s.step end
    if ev.type~="kick" and ev.type~="super" then return end
    local high=ev.type=="kick" and ev.y>=attacks.AIR
    local both=not ev.demolition and (ev.side~=s.pony.aim or
        (ev.side~=self.side and s.step-self.when<=math.round(strike.CONTACT_TIME/tuning.STEP)))
    self.side=ev.side
    self.when=s.step
    local body=attacks.weightShift(ev,high,both,s.tally.combo)
    local leg=if both then "scissors" else attacks.legStrike(ev,high)
    self.act=body.."_"..leg
    if s.step-self.faceAt>=attacks.FACE_HOLD or both then
        self.face=attacks.expression(s,ev,both)
        self.faceAt=s.step
    end
end
function Wing:stance(s,at)
    local paid=s.meter.special
    if s.phase=="dead" then return "exhausted",at-self.hurt end
    local age=at-self.when-strike.winningDelay(s)/tuning.STEP
    if self.act~="" and age<self.data.clips[self.act].span then return self.act,math.max(0,age) end
    if paid and not paid.footwork then return paid.id,at-paid.startTick end
    if s.phase=="clear" or s.phase=="pick" then return "victory",(s.time-s.since)/tuning.STEP end
    if s.phase=="travel" then return "gallop",at end
    if at-self.hurt<self.data.clips.stagger.span then return "stagger",at-self.hurt end
    if rampage(s) then return "rampage",at end
    if s.pony.whiffs>=3 and s.time-s.pony.lastKick.at<2.5 then return "dizzy",at end
    if at-self.cheer<self.data.clips.taunt.span then return "taunt",at-self.cheer end
    return "breathe",at
end
local function faceSwap(row,face)
    local angle=math.rad(row[4])
    local dx=face.x+face.w*(0.5-face.pivot[1])
    local dy=face.y+face.h*(0.5-face.pivot[2])
    return row[2]+dx*math.cos(angle)-dy*math.sin(angle),
        row[3]+dx*math.sin(angle)+dy*math.cos(angle),face.w,face.h
end
function Wing:pose(draw,clip,age,side,x,y,k,z,expression,wreck)
    self.presented=clip
    local meta=self.data.clips[clip]
    local relative=if meta.loop then age%meta.span else math.clamp(age,0,meta.span)
    local index=math.min(math.floor(relative/self.data.step)+1,meta.samples)
    local samples=self.clips[clip]
    local row=samples[index]
    local facing=-side
    for i=1,#self.data.slots do
        local part=row[i]
        local name=self.data.labels[part[1]]
        local dx,dy,w,h=part[2],part[3],part[5],part[6]
        if name=="sprites/head" and expression then
            local face=self.data.faces["face:"..expression]
            name=face.frame
            dx,dy,w,h=faceSwap(part,face)
        end
        local angle=part[4]
        if wreck then name,dx,dy,w,h,angle=wreck:joint(i,name,dx,dy,w,h,angle) end
        local key=if facing==1 then name else "~"..name
        draw:art(key,x+dx*k*facing,y+dy*k,w*k,h*k,z+i,angle*facing,part[8])
    end
    self.hoofX=x+row[8][1]*k*facing
    self.hoofY=y+row[8][2]*k
    self.hatX=x+row[9][1]*k*facing
    self.hatY=y+row[9][2]*k
end
function Wing:draw(draw,s,tick,x,y,k,z,side,wreck)
    local act,age=self:stance(s,tick)
    local face=if tick-self.faceAt<39 and (not s.meter.special or s.meter.special.footwork) then self.face else nil
    self:pose(draw,act,age,side or s.pony.aim,x,y,k,z,face,wreck)
end
return Wing
