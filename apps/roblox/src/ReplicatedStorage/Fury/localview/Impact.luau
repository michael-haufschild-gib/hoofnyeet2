local lane=require("../shared/games_fury_src_view_players_runway")
local T=require("../shared/game_tuning")
local Roster=require("../shared/game_content_roster")
local Impact={}
Impact.__index=Impact

local function pool(count)
    local records=table.create(count)
    for i=1,count do records[i]={tick=-1000} end
    return records
end
function Impact.new(caps)
    return setmetatable({flight=pool(caps.loot),text=pool(caps.popups),chips=pool(caps.effects),
        a=0,b=0,c=0},Impact)
end
function Impact:note(step,word,x,y,tint,site,rail)
    self.b=self.b%#self.text+1
    local row=self.text[self.b]
    row.site,row.rail=site,rail
    row.tick,row.word,row.x,row.y,row.tint=step,word,x,y,tint
end
function Impact:spray(step,x,y,dir,n,color,site,rail)
    for i=1,n do
        self.c=self.c%#self.chips+1
        local c=self.chips[self.c]
        c.site,c.rail=site,rail
        c.tick,c.x,c.y,c.dir,c.color=step,x,y,dir,color
        c.vy=225+(step+i*71)%265
        c.vx=dir*(71+(step+i*121)%346)
    end
end
local function rolling(s,ev)
    for i=0,s.missiles.length-1 do
        local m=s.missiles[i]
        if m.uid==ev.uid and m.kind=="drive" and m.actor==ev.actor and not m.bounced then return true end
    end
    return false
end
function Impact:event(s,ev,carried)
    local kind=ev.type
    if kind=="kill" then
        local site=if ev.cause=="drive" then ev else nil
        local rail=if site then lane.approachLane(s,site) else nil
        if not carried and not rolling(s,ev) then
            self.a=self.a%#self.flight+1
            local e=self.flight[self.a]
            e.site,e.rail=site,rail
            e.tick,e.actor,e.x,e.y,e.side=s.step,ev.actor,ev.x,ev.y,ev.side
            e.rotation=if ev.side==1 then 520 else -520
        end
        self:spray(s.step,ev.x,ev.y+44,ev.side,5,0xffc742,site,rail)
        self:note(s.step,"+"..ev.points,ev.x,ev.y+107,0xffefca,site,rail)
    elseif kind=="kick" then
        if ev.grade~="whiff" then
            self:note(s.step,string.upper(ev.grade),ev.side*100,155,if ev.grade=="perfect" then 0xffcf45 else 0x83f8c1)
            self:spray(s.step,ev.side*ev.d,ev.y+54,ev.side,4,0xffefca)
        end
    elseif kind=="blast" then
        self:spray(s.step,ev.x,ev.y+50,1,5,0xff772e)
        self:spray(s.step,ev.x,ev.y+50,-1,5,0xffbf28)
    elseif kind=="block" or kind=="bonk" then
        self:note(s.step,if kind=="block" then "BLOCK" else "BONK!",ev.side*110,130,0xabe6ff)
    elseif kind=="rampart" then
        self:note(s.step,if ev.stage=="spill" then "SPILL!" else "BREACH!",0,175,0xffcf45)
    elseif kind=="hurt" then
        self:spray(s.step,0,68,-ev.side,6,0xff826a)
    end
end
-- Project on draw so a change of viewport cannot detach chips from the victim.
local function origin(row,span)
    local site=row.site
    if not site then return row.x,row.y end
    local distance=math.abs(site.x)
    local depth=lane.approachDepth(site,span,distance)
    local rise=lane.approachFloor(site,row.rail,depth,distance,span)
    return row.x-site.side*depth,row.y-rise
end
function Impact:draw(d,tick,x,floor,k)
    local span=d.w/(2*k)
    for _,e in ipairs(self.flight) do
        local age=tick-e.tick
        if age<0 or age>=84 then continue end
        local t=age*T.STEP
        local ox,oy=origin(e,span)
        local px=x+d:rail(ox,k)+e.side*515*t*k
        local py=floor-(oy+54+t*(825-940*t))*k
        local id="a/"..e.actor
        local rect=d.library.index[id]
        local h=math.min(112,Roster.actorDef(e.actor).h)*k
        d:art(id,px,py,h*rect[4]/rect[5],h,44,t*e.rotation)
    end
    -- Reserve the visible controls, actors and damage rim before spending spare boxes on debris.
    for _,n in ipairs(self.chips) do
        if d.n.box==d.caps.box then break end
        local age=tick-n.tick
        if age<0 or age>=46 then continue end
        local t=age*T.STEP
        local ox,oy=origin(n,span)
        local px=x+d:rail(ox,k)+n.vx*t*k
        local py=floor-(oy+t*(n.vy-995*t))*k
        d:box(px,py,k*6,k*12,n.color,47,1,age*n.dir*14)
    end
    for i,n in ipairs(self.text) do
        local age=tick-n.tick
        if age<0 or age>=54 then continue end
        local ox,oy=origin(n,span)
        local px=math.clamp(x+d:rail(ox,k),47,d.w-47)
        local py=math.max(40,floor-(oy+age*1.2+(i%3)*14)*k)
        local w=math.min(129,104*k+43)
        d:words(n.word,px,py,w,math.clamp(k*26,13,28),n.tint,53,nil,(i%3-1)*7)
    end
end
return Impact
