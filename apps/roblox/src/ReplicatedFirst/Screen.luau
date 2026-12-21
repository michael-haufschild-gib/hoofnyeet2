local Screen={}
Screen.__index=Screen
local kinds={art="ImageLabel",text="TextLabel",box="Frame",tread="TextLabel"}
local kindsInOrder={"box","art","text","tread"}
local centered=Vector2.new(0.5,0.5)
local function color(value)
    return Color3.fromRGB(bit32.extract(value,16,8),bit32.extract(value,8,8),bit32.extract(value,0,8))
end
local function newItem(root,kind,index)
    local node=Instance.new(kinds[kind])
    node.Name=kind..index
    node.Visible=false
    node.AnchorPoint=centered
    node.BorderSizePixel=0
    node.Active=false
    node.Selectable=false
    if kind~="box" then node.BackgroundTransparency=1 end
    if kind=="text" or kind=="tread" then
        node.Text=""
        node.Font=Enum.Font.FredokaOne
        node.TextScaled=true
        node.TextWrapped=false
        node.TextStrokeColor3=color(0x21152d)
        node.TextStrokeTransparency=0.18
    elseif kind=="art" then
        node.ScaleType=Enum.ScaleType.Stretch
    end
    node.Parent=root
    return {node=node,visible=false}
end
function Screen.new(root,caps)
    local self=setmetatable({root=root,lists={},last={},misses=0,frames=0},Screen)
    for _,kind in ipairs(kindsInOrder) do
        local list=table.create(caps[kind])
        for i=1,caps[kind] do list[i]=newItem(root,kind,i) end
        self.lists[kind]=list
        self.last[kind]=0
    end
    return self
end
function Screen:reserve(kind,count)
    local list=self.lists[kind]
    for i=#list,count+1,-1 do
        list[i].node:Destroy()
        list[i]=nil
    end
    for i=#list+1,count do list[i]=newItem(self.root,kind,i) end
    self.last[kind]=math.min(count,self.last[kind])
end
local function hide(cache)
    local node=cache.node
    if cache.visible then node.Visible=false cache.visible=false end
    if cache.page then
        node.ImageContent=Content.none
        cache.page=nil
        cache.cell=nil
    end
end
local function transform(cache,c)
    local node=cache.node
    if cache.x~=c.x or cache.y~=c.y then
        node.Position=UDim2.fromOffset(c.x,c.y)
        cache.x,cache.y=c.x,c.y
    end
    if cache.w~=c.w or cache.h~=c.h then
        node.Size=UDim2.fromOffset(c.w,c.h)
        cache.w,cache.h=c.w,c.h
    end
    if cache.turn~=c.turn then node.Rotation=c.turn cache.turn=c.turn end
    if cache.z~=c.z then node.ZIndex=c.z cache.z=c.z end
end
local function label(cache,c)
    local node=cache.node
    if cache.value~=c.value then node.Text=c.value cache.value=c.value end
    if cache.plain~=c.plain then
        node.TextStrokeTransparency=if c.plain then 1 else 0.18
        cache.plain=c.plain
    end
    if cache.font~=c.font then
        node.Font=if c.font=="small" then Enum.Font.SourceSansBold else Enum.Font.FredokaOne
        cache.font=c.font
    end
end
local function art(cache,cell,image,crop)
    if cache.page~=image then
        cache.node.ImageContent=image.value
        cache.page=image
    end
    if cache.cell~=cell or cache.crop~=crop then
        local x,y,w,h=cell[2],cell[3],cell[4],cell[5]
        if crop then
            local dx=math.min(w-1,math.floor(crop[9]*w/255))
            local dy=math.min(h-1,math.floor(crop[10]*h/255))
            x+=dx
            y+=dy
            w=math.clamp(math.ceil(crop[11]*w/255),1,w-dx)
            h=math.clamp(math.ceil(crop[12]*h/255),1,h-dy)
        end
        cache.node.ImageRectOffset=Vector2.new(x,y)
        cache.node.ImageRectSize=Vector2.new(w,h)
        cache.cell=cell
        cache.crop=crop
    end
end
local function paint(self,cache,kind,c,index,images)
    if kind=="art" then
        local cell=index[c.value]
        local image=cell and images[cell[1]]
        if not image then
            self.misses+=1
            hide(cache)
            return
        end
        art(cache,cell,image,c.crop)
    elseif kind~="box" then label(cache,c) end
    transform(cache,c)
    local node=cache.node
    if cache.color~=c.color then
        local rgb=color(c.color)
        if kind=="box" then node.BackgroundColor3=rgb
        elseif kind~="art" then node.TextColor3=rgb
        else node.ImageColor3=rgb end
        cache.color=c.color
    end
    if cache.alpha~=c.alpha then
        local alpha=math.clamp(1-c.alpha,0,1)
        if kind=="box" then node.BackgroundTransparency=alpha
        elseif kind=="tread" then
            node.TextTransparency=alpha
            node.TextStrokeTransparency=0.18+0.82*alpha
        elseif kind=="text" then node.TextTransparency=alpha
        else node.ImageTransparency=alpha end
        cache.alpha=c.alpha
    end
    if not cache.visible then node.Visible=true cache.visible=true end
end
function Screen:apply(d,images)
    self.frames+=1
    for _,kind in ipairs(kindsInOrder) do
        local list=self.lists[kind]
        local rows=d.data[kind]
        local count=d.n[kind]
        for i=1,count do paint(self,list[i],kind,rows[i],d.library.index,images) end
        for i=count+1,self.last[kind] do hide(list[i]) end
        self.last[kind]=count
    end
end
function Screen:destroy()
    for _,kind in ipairs(kindsInOrder) do
        for _,cache in ipairs(self.lists[kind]) do cache.node:Destroy() end
    end
    table.clear(self.lists)
end
return Screen
