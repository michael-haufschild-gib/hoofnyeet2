local Warehouse={}
Warehouse.__index=Warehouse

-- Only a single bounded page can be in flight. The client never supplies a path.
function Warehouse.new(library)
    return setmetatable({pages=library.pages,prev=0,credits=4},Warehouse)
end
function Warehouse:open(page,token,now)
    if type(page)~="string" or #page>32 then return false end
    if type(token)~="number" or token%1~=0 or token<=self.prev or token>2147483647 then return false end
    if self.opened or not self.pages[page] then return false end
    self.credits=math.min(4,self.credits+20*(now-(self.last or now)))
    self.last=now
    if self.credits<1 then return false end
    self.credits-=1
    self.prev=token
    self.opened=page
    self.index=0
    return true
end
function Warehouse:step(send)
    if not self.opened then return end
    self.index+=1
    send(self.opened,self.prev,self.index)
    if self.index==self.pages[self.opened][3] then self.opened=nil end
end
return Warehouse
