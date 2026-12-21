local J=require("../shared/js")
local path=require("../shared/game_content_realms").standardRoute()
local venue=require("../shared/game_content_venues").venueAt
local demolition=require("../shared/game_demolition").demolitionAt
local powerCount=require("../shared/game_types_footwork").powerCount
local Gallery={}
Gallery.__index=Gallery

local function wanted(self,page,immediate)
    if self.wanted[page]==nil then table.insert(self.order,page) end
    self.wanted[page]=self.wanted[page] or immediate
end
local function atlas(self,key,immediate)
    local item=self.lib.index[key]
    assert(item,"missing atlas "..key)
    wanted(self,item[1],immediate)
end
local function course(self,route,stop,immediate)
    local id=venue(route,stop).level
    atlas(self,"w/"..id,immediate)
    for _,page in ipairs(self.lib.courses[id]) do wanted(self,page,immediate) end
end
local function bonus(self,stop,required)
    local round=demolition(stop)
    if not J.nilish(round) then atlas(self,"d/"..round.target.."/0",required) end
end
local function stage(self,app,s)
    local plan=if app.pending then app.pending.plan else nil
    local route=if s then s.route else path
    local resume=if plan and not J.nilish(plan.resume) then plan.resume else nil
    local stop=if s then s.stop elseif resume then resume.stop else 0
    local phase=if s then s.phase else "loading"
    if phase=="demolition" or (not s and resume and resume.pending=="demolition") then
        bonus(self,stop,true)
        atlas(self,"w/"..venue(route,stop-1).level,true)
    end
    course(self,route,stop,true)
    for _,page in ipairs(self.poses) do wanted(self,page,true) end
    if phase=="pick" or phase=="boss" or phase=="clear" then
        for _,page in ipairs(self.gear) do wanted(self,page,phase=="pick") end
    end
    if phase=="boss" or phase=="clear" or phase=="pick" or phase=="travel" then
        bonus(self,stop+1,false)
        course(self,route,stop+1,false)
    end
end
local function menu(self,screen)
    if screen~="waiting" then
        for _,id in ipairs({"title1","pony1","stages1"}) do
            if self.images[id] then wanted(self,id,false) end
        end
    end
    if screen=="waiting" or screen=="starting" then
        atlas(self,"logo",true)
        atlas(self,"sprites/head",true)
    elseif screen=="title" then
        atlas(self,"logo",true)
        atlas(self,"sprites/head",true)
        atlas(self,"w/1",true)
    elseif screen=="gear" then
        for _,page in ipairs(self.gear) do wanted(self,page,true) end
    elseif screen~="controls" then
        atlas(self,"sprites/head",true)
        if screen~="records" then
            for _,page in ipairs(self.poses) do wanted(self,page,true) end
        end
    end
end
local function book(self,app,code)
    local bill=app.book
    if not bill then return end
    if code then
        for _,id in ipairs(bill.index[code].pages) do wanted(self,id,app.studio~=nil) end
    end
    if app.studio then atlas(self,"a/sheep",true) end
    local run=app.match and app.match.state or (app.pending and app.pending.plan.resume)
    self.earned=0
    if J.nilish(run) then return end
    local arriving=run.phase=="clear" or run.phase=="pick" or run.phase=="travel"
    self.earned=powerCount(run.seed,run.stop+(if arriving then 1 else 0))
    -- Late cold starts can reach the first strike before the last sheet arrives.
    -- Keep travel speculative and never stall an active exchange on a move.
    local opening=run.phase=="intro" or (app.pending~=nil and run.pending~="demolition")
    for i=1,self.earned do
        for _,id in ipairs(bill.index[bill.order[i]].pages) do wanted(self,id,opening) end
    end
end
local function free(self,id)
    local page=self.images[id]
    self.used-=page.pixels
    page.free()
    self.images[id]=nil
end
function Gallery.new(library,allocate)
    local poses={}
    local gear={}
    for name in pairs(library.pages) do
        if string.match(name,"^pony") then table.insert(poses,name) end
        if string.match(name,"^gear") then table.insert(gear,name) end
    end
    table.sort(poses)
    table.sort(gear)
    return setmetatable({
        lib=library,allocate=allocate,poses=poses,gear=gear,order={},wanted={},
        images={},errors={},token=0,used=0,peak=0,issued=0,consumed=0,
    },Gallery)
end
function Gallery:plan(app)
    local s=if app.match then app.match.state else nil
    local focus=if app.studio then app.studio.figure.code elseif app.stage then app.stage.show.code else nil
    if self.focus==focus and self.screen==app.screen and self.pendingRun==app.pending
        and self.stop==(s and s.stop) and self.seed==(s and s.seed) and self.phase==(s and s.phase) then return end
    self.focus=focus
    self.screen=app.screen
    self.stop=s and s.stop
    self.seed=s and s.seed
    self.phase=s and s.phase
    self.pendingRun=app.pending
    table.clear(self.order)
    table.clear(self.wanted)
    if s or app.pending then stage(self,app,s) else menu(self,app.screen) end
    book(self,app,focus)
    for id in pairs(self.images) do
        if self.wanted[id]==nil then free(self,id) end
    end
    for id in pairs(self.errors) do
        if self.wanted[id]==nil then self.errors[id]=nil end
    end
end
function Gallery:accept(page,token,index,bytes,now)
    local p=self.pending
    if not p or page~=p.page or token~=p.token then return false end
    if index~=#p.parts+1 or index>self.lib.pages[page][3] then return false end
    if typeof(bytes)~="buffer" or buffer.len(bytes)>72000 then return false end
    self.consumed+=buffer.len(bytes)
    p.parts[index]=bytes
    p.last=now
    return true
end
local function deliver(self,p,meta)
    if self.wanted[p.page]==nil then return end
    local ok,record=pcall(self.allocate,p.parts,meta[1],meta[2])
    if not ok or not record then
        self.errors[p.page]=tostring(record)
        return
    end
    record.pixels=meta[1]*meta[2]*4
    self.used+=record.pixels
    self.peak=math.max(self.peak,self.used)
    self.images[p.page]=record
end
function Gallery:step(now,request)
    local p=self.pending
    if p then
        local meta=self.lib.pages[p.page]
        if #p.parts==meta[3] then deliver(self,p,meta)
        elseif now-p.last<15 then return
        elseif self.wanted[p.page]~=nil then self.errors[p.page]="transfer timed out" end
        self.pending=nil
    end
    -- A short transfer can finish faster than the warehouse grants its next slot.
    if self.nextRequest and now<self.nextRequest then return end
    for _,id in ipairs(self.order) do
        if not self.images[id] and not self.errors[id] then
            self.token+=1
            self.issued+=1
            self.nextRequest=now+1/20
            self.pending={page=id,token=self.token,last=now,parts={}}
            request(id,self.token)
            return
        end
    end
end
function Gallery:blocked()
    for id in pairs(self.errors) do
        if self.wanted[id] then return id end
    end
    return nil
end
function Gallery:ready()
    for id,needed in pairs(self.wanted) do
        if needed and not self.images[id] then return false end
    end
    return true
end
function Gallery:progress()
    local all,done=0,0
    for id,needed in pairs(self.wanted) do
        if needed then
            all+=self.lib.pages[id][3]
            if self.images[id] then done+=self.lib.pages[id][3]
            elseif self.pending and self.pending.page==id then done+=#self.pending.parts end
        end
    end
    return "Preparing artwork   "..math.floor(100*done/math.max(1,all)).."%"
end
function Gallery:retry()
    table.clear(self.errors)
end
function Gallery:destroy()
    self.pending=nil
    for id in pairs(self.images) do free(self,id) end
end
return Gallery
