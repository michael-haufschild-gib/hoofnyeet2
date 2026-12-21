local J=require("../shared/js")
local T=require("../shared/game_tuning")
local Panels=require("../shared/games_fury_src_view_demolition_panels")
local Parts=require("../shared/games_fury_src_view_demolition_fittings")
local Arc=require("../shared/games_fury_src_view_demolition_flights").ScrapArc
local Shell={}
Shell.__index=Shell

local function fit(self,part)
    if not part then return end
    local piece={x=part[2],y=part[3],rotation=0}
    table.insert(self.flights,{piece=piece,flight=Arc(piece),part=part})
end

-- Screen crops atlas cells in 255ths. Overlap each painted hinge by one source pixel.
local function panel(x,y,w,h)
    local scale=255/288
    return {[9]=x*scale,[10]=y*scale,[11]=w*scale,[12]=h*scale,width=w,height=h}
end
local function cut(bound,floor)
    local a,b,top=bound[1],bound[2],bound[3]
    return {
        left=panel(0,0,a+1,floor),right=panel(b-1,0,289-b,floor),
        spine=panel(a,top,b-a,floor-top),roof=panel(a,0,b-a,top+1),
    }
end
function Shell.new(round)
    local id=round.target
    local bound=Panels.PLATES[id]
    local self=setmetatable({
        bound=bound,key="d/"..id.."/",flights={},
        springs={[-1]=Panels.Recoil(),[1]=Panels.Recoil()},
        skins={cut(bound,bound[4]),cut(bound,bound[5])},broken=-10,force=0,
    },Shell)
    for _,part in J.iter(Parts.FITTINGS[id]) do fit(self,part) end
    if round.lap>0 then fit(self,Parts.REBUILT[id]) end
    return self
end

local function loosen(item,time,stage,side)
    local part=item.part
    if part[6]~=stage then return end
    local name,x=part[0],part[2]
    local out=if math.abs(x)<10 then -side else math.sign(x)
    local radius=Parts.contactRadius(name,part[4])
    if name=="wheel" then
        local vx=out*264
        item.flight.launch(time,vx,476,vx/radius,radius)
    else
        local push=if out==side then 117 else 167
        local tall=name=="door" or name=="flap" or name=="wing"
        local face=if name=="ring" then nil elseif tall then 0 else math.pi*0.5
        item.flight.launch(time,out*push,349,out*8,radius,face)
    end
end
function Shell:hit(tick,side,hard,stage)
    local time=tick*T.STEP
    self.springs[side].press(time,(if hard then 1 else 0.7)*(if stage>0 then 1.28 else 1))
    if stage==0 then return end
    self.broken=time
    self.force=if stage==4 then 275 else 155
    for _,item in ipairs(self.flights) do loosen(item,time,stage,side) end
end
function Shell:pose(tick,bend)
    self.time=tick*T.STEP
    self.bend=bend
    local age=self.time-self.broken
    self.jump=math.max(0,age*(self.force-955*age))
    self.left=self.springs[-1].displacement(self.time)
    self.right=self.springs[1].displacement(self.time)
    local jolt=self.left-self.right
    self.yaw=jolt*0.035
    self.dx,self.dy=jolt*6,-self.jump-math.abs(self.yaw)*self.bound[0]
    self.edge=self.bound[0]-2.5*bend-5*math.max(self.left,self.right)
    return self.edge,math.abs(jolt)
end

local function slab(self,draw,crop,x,y,angle,anchor)
    local w,h=crop.width,crop.height
    local dx,dy=(0.5-anchor)*w,-h*0.5
    local sx=x+dx*math.cos(angle)-dy*math.sin(angle)
    local sy=y+dx*math.sin(angle)+dy*math.cos(angle)
    local u=Panels.UNIT*self.k
    local px=self.x+u*(sx*math.cos(self.yaw)-sy*math.sin(self.yaw))
    local py=self.y+u*(sx*math.sin(self.yaw)+sy*math.cos(self.yaw))
    local tile=draw:art(self.skin,px,py,u*w,u*h,22,math.deg(angle+self.yaw))
    if tile then tile.crop=crop end
end
local function front(self,draw)
    local bend=self.bend
    local index=if bend>=4 then 2 elseif bend>=2 then 1 else 0
    local bound=self.bound
    local floor=bound[4+index]
    self.skin=self.key..index
    if index==2 then
        local body=(144-floor)*Panels.UNIT*self.k
        draw:art(self.skin,self.x,self.y+body,240*self.k,240*self.k,22,math.deg(self.yaw))
        return
    end
    local row=self.skins[index+1]
    local a,b=bound[1]-144,bound[2]-144
    local tuck=bend*3
    slab(self,draw,row.left,a+1+tuck+self.left*6,0,bend*0.016+self.left*0.049,1)
    slab(self,draw,row.right,b-1-tuck-self.right*6,0,-bend*0.016-self.right*0.049,0)
    slab(self,draw,row.spine,a,0,0,0)
    local lift=bound[3]-floor+1+bend*4-self.jump*0.65
    slab(self,draw,row.roof,(a+b)*0.5,lift,(self.left-self.right)*0.09+bend*0.018,0.5)
end
local function fitting(self,draw,item,x,y)
    local part=item.part
    if part[5]>self.bend then return end
    local piece=item.piece
    local dx,dy,angle=part[2],part[3],self.yaw
    if item.flight.at>=0 then
        item.flight.pose(self.time)
        dx,dy,angle=piece.x,piece.y,piece.rotation
    elseif part[6]<=self.bend then return
    else
        x,y=self.x,self.y
        dx,dy=dx-dy*angle,dy+dx*angle
    end
    local size=part[4]*self.k
    local px,py=x+dx*self.k,y+dy*self.k
    if part[0]=="ring" then
        for i=0,7 do
            local a=angle+i*math.pi*0.25
            draw:box(px+size*0.4*math.sin(a),py-size*0.4*math.cos(a),size*0.4,size*0.13,draw.gold,25,1,math.deg(a))
        end
    else draw:art(self.key..part[1],px,py,size,size,25,math.deg(angle)) end
end
function Shell:draw(draw,x,y,k)
    self.k,self.x,self.y=k,x+k*self.dx,y+k*self.dy
    front(self,draw)
    for _,item in ipairs(self.flights) do fitting(self,draw,item,x,y) end
end
return Shell
