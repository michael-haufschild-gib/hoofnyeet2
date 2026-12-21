-- Only the title pose and menu gestures are needed to show a playable home screen.
local Wardrobe={}
Wardrobe.__index=Wardrobe

local function piece(root,name)
    local module=root:WaitForChild(name,30)
    assert(module,"Missing motion "..name)
    return require(module)
end
function Wardrobe.new(shared,bill)
    local self=setmetatable({index=bill.index,order=bill.order,pages=bill.pages,clips={},
        main=shared,poseRoot=shared:WaitForChild("Poses"),poses={}},Wardrobe)
    for _,name in ipairs({"breathe","taunt","victory","buck_hoof","splits_scissors"}) do
        self.poses[name]=piece(self.poseRoot,name)
    end
    return self
end
local function learn(self,code)
    if self.clips[code] then return end
    local id=self.index[code].file
    local module=self.showRoot:FindFirstChild(id)
    if module then self.clips[code]=require(module) end
end
local function initialize(self)
    if not self.expanded and not self.loading then
        self.loading=true
        self.showRoot=self.main:WaitForChild("Shows")
        local full=piece(self.main,"Resources")
        for name,clip in pairs(full) do self.poses[name]=clip end
        self.expanded=true
    end
end
function Wardrobe:warm(app,art)
    local field=app.match or app.pending
    if not field and not app.studio then
        table.clear(self.clips)
        self.ready=nil
        return
    end
    initialize(self)
    if not self.expanded then return end
    local focus=art.focus
    self.blocked=app.studio and art:blocked()
    if focus then learn(self,focus) end
    self.ready=if focus and self.clips[focus] and art:ready() then focus else nil
    if not field then return end
    local remaining=2
    for i=1,art.earned do
        local code=self.order[i]
        if not self.clips[code] then
            if remaining==0 then return false end
            learn(self,code)
            if not self.clips[code] then return false end
            remaining-=1
        end
    end
    return true
end
return Wardrobe
