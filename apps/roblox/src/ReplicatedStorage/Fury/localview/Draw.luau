-- Data-only frame commands. The Studio adapter has exactly these many display objects.
local spawnDistance=require("../shared/game_tuning").SPAWN
local ease=require("../shared/core_ease").ease
local Draw={}
Draw.__index=Draw
Draw.ink=0x231731
Draw.cream=0xffefca
Draw.gold=0xffc742
Draw.mint=0x73eac6
Draw.red=0xdf4449
Draw.plum=0x402951
Draw.rose=0xff826a
function Draw.new(library,pools)
    local caps={art=pools.actors+pools.loot+math.max(36,(pools.show or 0)+9),text=pools.popups+pools.actors+39,box=pools.effects+76,tread=0}
    local self=setmetatable({library=library,caps=caps,pools=pools,data={},n={},high={},over=0,
        zones={},buttons=0,selected=0,gamepad=false},Draw)
    self.floorArt=caps.art
    for kind,limit in pairs(caps) do
        local list=table.create(limit)
        for i=1,limit do list[i]={} end
        self.data[kind]=list
        self.high[kind]=0
    end
    for i=1,20 do self.zones[i]={} end
    return self
end
-- A command must wait its own rest before it can return. Reserve each current track's
-- worst frame plus two new tracks outside PreRender, release excess on the next title.
function Draw:prepareActs(company)
    local peak=self.pools.show or 0
    local count=self.floorArt
    if company then
        if #company.live==0 then return false end
        local reserve=company:capacity(peak)+peak*2
        count=math.max(count,self.pools.actors+self.pools.loot+9+reserve)
        if count<=self.caps.art then return false end
    end
    if self.caps.art==count then return false end
    local items=self.data.art
    for i=#items,count+1,-1 do items[i]=nil end
    for i=#items+1,count do items[i]={} end
    self.caps.art=count
    return true
end
-- Heartbeat warms a pair per actor in the approach to the first packed stacks.
-- Returning to the title releases the commands and the matching display labels.
function Draw:prepareTreads(s)
    local count=if s and s.stop>=80 then self.pools.actors*2 else 0
    if count==self.caps.tread then return false end
    local items=table.create(count)
    for i=1,count do items[i]={} end
    self.data.tread,self.caps.tread=items,count
    self.n.tread=0
    return true
end
function Draw:begin(w,h)
    self.w,self.h=w,h
    self.n.art,self.n.box,self.n.text,self.n.tread=0,0,0,0
    self.buttons=0
    self.over=0
end
-- Wide windows expose the ends of the track. Keep the last banked
-- drive at 372 fixed. Beyond it the lane gains the same 225 units
-- of wing space as a headliner. Debris and bolts share that projection.
function Draw:rail(position,k)
    local distance=math.abs(position)
    local extra=self.w/2-(spawnDistance-225)*k
    if distance<=380 or extra<=0 then return position*k end
    local progress=ease.smoothstep((distance-380)/(spawnDistance-380))
    return position*k+math.sign(position)*progress*extra
end
local function put(self,kind,value,x,y,w,h,color,z,turn,alpha)
    if w<=0 or h<=0 then return end
    local i=self.n[kind]+1
    local item=self.data[kind][i]
    if not item then self.over+=1 return end
    self.n[kind]=i
    self.high[kind]=math.max(self.high[kind],i)
    item.crop=nil
    item.value,item.x,item.y,item.w,item.h=value,x,y,w,h
    item.color,item.z,item.turn,item.alpha=color,z,turn or 0,alpha or 1
    return item
end
function Draw:box(x,y,w,h,color,z,alpha,turn)
    return put(self,"box",false,x,y,w,h,color,z,turn,alpha)
end
function Draw:art(key,x,y,w,h,z,turn,color,alpha)
    return put(self,"art",key,x,y,w,h,color or 0xffffff,z,turn,alpha)
end
function Draw:tread(x,y,size,z,turn,alpha)
    put(self,"tread","V",x,y,size,size,0xff372a,z,turn,alpha)
end
function Draw:words(text,x,y,w,h,color,z,font,turn,plain)
    local item=put(self,"text",text,x,y,w,h,color,z,turn)
    if item then item.font=font or "bold" item.plain=plain end
end
function Draw:hit(x,y)
    for i=self.buttons,1,-1 do
        local region=self.zones[i]
        if x>=region.x and x<region.r and y>=region.y and y<region.b then return region.key,i end
    end
    return nil
end
function Draw:find(key)
    for i=1,self.buttons do if self.zones[i].key==key then return self.zones[i] end end
    return nil
end
function Draw:join(key,x,y,w,h)
    self.buttons+=1
    local zone=self.zones[self.buttons]
    assert(zone,"too many controls")
    zone.key,zone.x,zone.y,zone.r,zone.b=key,x-w/2,y-h/2,x+w/2,y+h/2
end
function Draw:button(key,label,x,y,w,h,fill,z,sub,pressed,inset)
    local depth=if pressed then 0 else math.min(4,h*0.07)
    local face=if pressed then self.cream else fill
    local border=if self.gamepad and self.buttons+1==self.selected then 0xffffff else self.ink
    self:join(key,x,y,w,h)
    self:box(x,y+depth/2,w,h-depth,border,z)
    self:box(x,y-depth/2,w-5,h-5-depth,face,z+1)
    if inset then
        y+=inset/2
        h-=inset
    else
        self:box(x,y-h/2+4,w-10,2,0xffffff,z+2,0.3)
    end
    local text=if face==self.plum or face==self.red then self.cream else self.ink
    self:words(label,x,y-depth/2-(if sub then h*0.12 else 0),w-14,
        math.min(if sub then h*0.42 else h*0.61,37),text,z+3,nil,0,true)
    if sub then self:words(sub,x,y+h*0.21,w-12,math.min(18,h*0.26),text,z+3,"small",0,true) end
end
return Draw
