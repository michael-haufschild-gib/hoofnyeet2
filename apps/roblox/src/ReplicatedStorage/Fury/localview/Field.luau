local J=require("../shared/js")
local path=require("../shared/game_combat_paths")
local kick=require("../shared/game_combat_kick")
local step=require("../shared/game_tuning").STEP
local running=require("../shared/game_combat_special").specialRunning
local cue=require("../shared/game_combat_carry").STRIKE_CUE
local position=require("../shared/game_combat_missiles").drivePosition
local roster=require("../shared/game_content_roster")
local actor=require("../shared/games_fury_src_view_players_motion")
local stage=require("../shared/games_fury_src_view_headliners_dais")
local lane=require("../shared/games_fury_src_view_players_runway")
local guests=require("../shared/game_content_realms")
local damage=require("../shared/game_combat_contact").contactDamage
local fans=require("../shared/game_types_footwork").fanMail
local Field={}
Field.__index=Field
local still={tilt=0,lift=0}
function Field.new()
    local marks=table.create(32)
    for i=1,32 do marks[i]={} end
    return setmetatable({members={},places=marks,place={},press={},warnings={},guest={undead=false},marks={},boss=nil},Field)
end
function Field:event(ev)
    if ev.type=="windup" then self.marks[ev.uid]=ev.at end
    if ev.type=="kill" then self.marks[ev.uid]=nil end
    if ev.type=="phase" and ev.phase=="intro" then table.clear(self.marks) end
end
local function marked(self,d,s,e,point,x,y,h,k)
    local warning=self.marks[e.uid]
    local imminent=(warning and s.time<warning) or actor.windingUp(e,s.time)
    local tag
    if imminent then tag="!"
    elseif e.kind=="vip" then tag="VIP"
    elseif e.dent then
        local recent=s.pony.scuffedUntil
        tag=if e.rung and recent and recent[e.side]==e.rung then "OPEN" else "DENT"
    elseif e.hard then tag="TIN"
    elseif e.kissBy and s.step<=e.kissBy then tag="PAIR!" end
    local width=math.max(37,56*k)
    if e.riders and e.riders>0 then
        if tag then width=math.max(70,111*k) end
        tag=(if tag then tag.." " else "").."+"..e.riders
    end
    if tag then
        local targetY=math.clamp(y-h*0.42,44,self.floor-20)
        local center=math.clamp(x,width/2,d.w-width/2)
        d:words(tag,center,targetY,width,math.clamp(29*k,14,29),if imminent then d.rose else d.gold,41)
    end
    if e.kind=="boss" then
        local width=math.max(44,0.72*h)
        local y0=math.max(43,y-h*0.55)
        local amount=math.clamp(e.hp/math.max(1,e.maxHp),0,1)
        d:box(x,y0,width,7,d.ink,34)
        d:box(x-(1-amount)*(width-4)/2,y0,(width-4)*amount,3,d.gold,35)
    end
    if e.kind=="shot" then
        local leading=if point.side==-1 then ">>" else "<<"
        d:words(leading,x,y-0.5*h,36,17,d.gold,42)
    end
end
-- Two pitched chevrons share the painted feet and cloak. The pooled
-- glyphs keep their dark outline even on a small display.
local function treads(self,d,s,e,body,k)
    if not body or not self.warn or e.crossed or e.kind=="vip" or e.kind=="pinata" then return end
    if e.kind=="boss" and e.path.type~="lunge" then return end
    if math.abs(body.x-d.w/2)>d.w/2+108*k then return end
    if self.mail==nil then self.mail=fans(s) end
    if damage(s,e,self.mail)~=2 then return end
    local size=math.clamp(body.h*0.26,14,32)
    local half=math.max(size*0.58,math.min(body.w,body.h)*0.45)
    local pitch=-e.side*math.clamp((math.abs(body.x-d.w/2)/k-138)*0.001,0,0.12)
    local y=body.y+0.47*body.h-size*0.5-math.abs(pitch)*half
    for side=-1,1,2 do
        local arm=half*side
        d:tread(body.x+arm,y+arm*pitch,size,body.z-1,side*19+math.deg(pitch),body.alpha)
    end
end
local function entrance(self,d,s,e,time,x,floor,k)
    local def=roster.actorDef(e.actor)
    local pos=path.sampleEnemy(e,time,self.place)
    local span=d.w/(2*k)
    local gait=if e.kind=="shot" then still else actor.gaitPose(def,e,pos,time)
    local h=def.h*e.size*stage.fitHeadliner(e,pos,span)*k
    local facing=if def.face~=0 and def.face~=-pos.side then -1 else 1
    local depth=lane.approachDepth(e,span,pos.d)
    local rise=lane.approachFloor(e,lane.approachLane(s,e),depth,pos.d,span)
    local px=x+d:rail(pos.x-pos.side*depth,k)
    local py=floor-(pos.y+gait.lift-rise)*k-0.47*h
    local key=(if facing==-1 then "~a/" else "a/")..e.actor
    local rect=d.library.index[key]
    local w=h*rect[4]/rect[5]
    if px+w<0 or px-w>d.w then return end
    self.guest.undead=if self.boss then e.actor==self.boss.actor else false
    local tint=actor.tintFor(e,self.guest,time)
    local turn=math.deg(actor.flightTurn(e,time,gait.tilt*facing))
    d:box(px,floor+rise*k,0.58*w,math.max(3,h*0.052),d.ink,11,0.33)
    local z=if e.kind=="shot" then 38 elseif e.kind=="boss" then 15 else 23-math.floor(pos.d/80)
    local body=d:art(key,px,py,w,h,z,turn,tint,actor.cloakAlpha(e,pos.d))
    if body and self.places[self.count+1] then
        self.count+=1
        local seat=self.places[self.count]
        seat.x,seat.y,seat.tall=(px-x)/k,(floor-py-h/2)/k,h/k
        self.members[e.uid]=seat
    end
    treads(self,d,s,e,body,k)
    marked(self,d,s,e,pos,px,py,h,k)
end
-- The tap belongs to the next tick. Judge its range and leg with the same
-- prediction as the thumb pad, including the tick a guard expires.
local function aim(self,d,s,x,floor,k,side)
    local press=self.press
    local target,incoming=nil,nil
    local first=cue
    for _,e in J.iter(s.enemies) do
        if not lane.approachesLane(e,side) then continue end
        target=kick.weighKick(s,side,e,target,press)
        local at=kick.strikeBeat(s,e)
        if e.kind=="vip" or J.nilish(at) then continue end
        local due=at-s.time
        if due>=-0.12 and due<=cue and (not incoming or due<first) then
            first,incoming=due,e
        end
    end
    local warning=lane.tinWarning(s,press,target,incoming)
    self.warnings[if side==-1 then "L" else "R"]=if warning~="" then warning else nil
    local ready=target and target.kind~="vip" and warning~="WAIT"
    local px=x+s.mods.reach*k*side
    d:box(px,floor-9*k,3,32*k,if ready then d.gold else d.cream,14,0.96)
    if ready then
        d:words(if side==-1 then "HOOF" else "YEET",px,floor+18*k,66,math.clamp(25*k,14,25),d.gold,42)
    end
end
function Field:draw(d,s,time,x,floor,k)
    if self.stop~=s.stop then
        self.stop=s.stop
        local plus=guests.plusOneAt(s.route,s.stop)
        self.boss=if not J.nilish(plus) then plus else nil
    end
    self.floor=floor
    table.clear(self.members)
    self.count=0
    self.warn=(s.phase=="wave" or s.phase=="boss") and guests.overtime(s.route,s.stop)
    self.mail=nil
    self.press.at=(J.round(s.time/step)+1)*step
    self.press.special=running(s.meter.special,s.step+1)
    aim(self,d,s,x,floor,k,-1)
    aim(self,d,s,x,floor,k,1)
    for _,e in J.iter(s.enemies) do entrance(self,d,s,e,time,x,floor,k) end
    for _,m in J.iter(s.missiles) do
        local key="a/"..m.actor
        local rect=d.library.index[key]
        local h=math.min(98,roster.actorDef(m.actor).h)*k
        local distance,height=m.d,h*0.71
        if m.turn then
            local tip=position(m)
            local depth=lane.laneDepth(d.w/(2*k),tip)
            distance=tip-depth
            height=(46+lane.laneRise(depth))*k
            local span=math.max(1,position(m,m["end"])-m.turn)
            local away=math.clamp((tip-m.turn)/span,0,1)
            h*=1-0.44*away
        end
        d:art(key,x+d:rail(distance*m.side,k),floor-height,h*rect[4]/rect[5],h,32,m.d*m.side)
    end
end
return Field
