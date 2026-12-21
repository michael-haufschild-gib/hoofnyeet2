-- Exercise both guarded entry points and their service connections.
local services=require("./services")
local stats=services.stats
local constructors=services.constructors
local warmed=services.warmed
local messages=services.messages
local acquisitions=services.acquisitions
local human=services.human
local input=services.input
local players=services.players
local studio=services.studio
local game=services.game
local menu=services.menu
local ui=services.ui
local root=services.root
local pair=services.pair
local origin=services.origin
local frame=services.frame

local function latest(word)
    for _,node in pairs(root.children) do
        if node.Visible and node.ClassName=="TextLabel" and node.Text==word then return node end
    end
end
local function awaitLabel(word,limit)
    for _=1,limit do
        frame()
        if latest(word) then return end
    end
    error("not displayed "..word)
end
local function touch(word)
    local control=assert(latest(word),word)
    local contact={UserInputType={Name="Touch"},Position=pair(
        control.Position.X+origin.X,control.Position.Y+origin.Y)}
    input.InputBegan:fire(contact,false)
    input.InputEnded:fire(contact)
end
local function key(kind,name,handled)
    local contact={UserInputType={Name=kind},KeyCode={Name=name}}
    input.InputBegan:fire(contact,handled)
    if name=="ButtonStart" then input.InputBegan:fire(contact,handled) end
    input.InputEnded:fire(contact)
end
awaitLabel("Start kicking",12)
for _=1,32 do frame() end
assert(#acquisitions==3 and acquisitions[1]=="title1" and acquisitions[2]=="pony1")
assert(warmed.breathe and not warmed.quake and not warmed.LLRR_LL)
local created=constructors.ImageLabel
local before=stats.writes
frame(0)
assert(stats.writes==before,"stationary title rewrote UI")
assert(not latest("Practice") and not latest("Moves"))
-- Deliver a seeded client profile for the earned lesson before exercising a fresh session.
local storage=game.children.ReplicatedStorage.children
local modules=storage.Fury.children.shared.children
local encode=studio.require(storage.Fury.children.bank.children.Codec).pack
local fresh=studio.require(modules.games_fury_src_save_save).FURY_SAVE.fresh
local profile=fresh()
profile.run=studio.require(modules.game_def).furySim.create({seed=11},studio.require(modules.js).new(0)).checkpoint
profile.run.stop=19
storage.FuryRun:FireClient(human,"profile",encode(profile))
awaitLabel("Moves",4)
stats.failOnce=true
touch("Moves")
awaitLabel("Watch",5)
for _,pair in ipairs({{"Touch","HOOF twice. POWER, then SPECIAL."},{"Gamepad","LB / L1"},{"KeyboardAndMouse","←"},{"Touch","HOOF twice. POWER, then SPECIAL."}}) do
    input.PreferredInput={Name=pair[1]}
    awaitLabel(pair[2],2)
end
touch("Watch")
frame()
for _,name in ipairs({"A","A","S","W"}) do
    key("Keyboard",name,false)
    frame(0.1875)
end
awaitLabel("Skip",12)
assert(warmed.LLRR_LL and not warmed.LRRL_LL)
awaitLabel("Retry artwork",60)
touch("Retry artwork")
awaitLabel("Skip",3)
for _=1,75 do frame() end
local countProps=0
for _,node in pairs(root.children) do
    if node.ClassName=="ImageLabel" and node.Visible and node.ZIndex==59 then
        assert(node.ImageRectSize.X>0 and node.ImageRectSize.Y>0)
        assert(not node.ImageContent.gone)
        countProps+=1
    end
end
assert(countProps>0,"practice props absent")
touch("Skip")
awaitLabel("Replay",3)
touch("Replay")
awaitLabel("Skip",3)
touch("Skip")
awaitLabel("Back",3)
touch("Back")
storage.FuryRun:FireClient(human,"profile",encode(fresh()))
awaitLabel("Start kicking",4)
touch("Start kicking")
awaitLabel("From start",4)
touch("From start")
awaitLabel("HOOF",300)
assert(not latest("POWER") and not warmed.LRRL_LL)
-- Same-time opening gestures fall on the Runner launch floor. Physical presses arrive later.
key("Keyboard","F",false)
stats.t+=0.0015
touch("HOOF")
key("Keyboard","D",false)
key("Keyboard","S",true)
key("Gamepad1","ButtonL2",false)
key("Keyboard","W",false)
for _=1,10 do frame() end
key("Gamepad1","ButtonStart",false)
awaitLabel("Resume",4)
local last=#messages
for _=1,60 do frame() end
assert(#messages<=last+1)
key("Gamepad1","ButtonA",false)
awaitLabel("YEET",3)
local function leave()
    key("Keyboard","P",false)
    awaitLabel("Title",4)
    touch("Title")
end
local grip={UserInputType={Name="Keyboard"},KeyCode={Name="W"}}
input.InputBegan:fire(grip,false)
frame()
local progress=#messages
input.WindowFocusReleased:fire()
input.WindowFocusReleased:fire()
input.InputEnded:fire(grip)
for _=1,14 do frame() end
assert(#messages>progress and latest("HOOF") and not latest("Resume"))
menu.MenuOpened:fire()
awaitLabel("Resume",4)
touch("Restart level")
awaitLabel("HOOF",4)
assert(stats.count==1 and constructors.ImageLabel==created)
awaitLabel("Kick when they reach the posts",92)
leave()
awaitLabel("Start kicking",55)
touch("Start kicking")
awaitLabel("From start",4)
touch("From start")
awaitLabel("HOOF",300)
awaitLabel("Kick when they reach the posts",92)
awaitLabel("Again",2400)
assert(not latest("Unbanked"))
local retry=stats.t
touch("Again")
awaitLabel("LEVEL 1",4)
assert(not latest("3"))
for i,label in ipairs({"3","2","1","GO!"}) do
    awaitLabel(label,80)
    local expected=1.2+(i-1)
    assert(math.abs(stats.t-retry-expected)<2/60,label)
    if i==1 then
        local paused=stats.t
        menu.MenuOpened:fire()
        awaitLabel("Resume",4)
        for _=1,45 do frame() end
        assert(not latest("Restart level"))
        touch("Resume")
        retry+=stats.t-paused
        awaitLabel("3",3)
    end
    touch("HOOF")
    touch("YEET")
end
for _=1,20 do frame() end
assert(stats.count==2 and constructors.ImageLabel==created and not latest("Unbanked"))
leave()
local resume="Continue   ·   Level 1"
awaitLabel(resume,55)
touch(resume)
awaitLabel("LEVEL 1",300)
awaitLabel("Kick when they reach the posts",92)
local edges,retries={},{}
for _,msg in ipairs(messages) do
    local tag,p=msg[1],msg[2]
    if tag=="input" then
        if p[8]~="step" then table.insert(retries,p[8]) end
        for _,row in ipairs(p[6]) do table.insert(edges,row[2]) end
    end
end
assert(table.concat(retries,",")=="restart,again")
local sent=table.concat(edges,",")
assert(sent=="L,R,sDown,sUp,cancel,sDown,cancel,cancel,L,R,L,R,L,R,L,R",sent)
assert(not latest("Unbanked"))
leave()
awaitLabel(resume,55)
touch("Free Play")
awaitLabel("Play level 1",4)
touch("200")
awaitLabel("Play level 200",4)
touch("Play level 200")
awaitLabel("POWER",900)
assert(latest("Free Play") and not latest("Unbanked"))
local firstFree=#messages
local function wheel(z,handled)
    input.InputChanged:fire({UserInputType={Name="MouseWheel"},Position={Z=z}},handled)
end
wheel(1,true)
wheel(0,false)
stats.t+=0.002
key("Keyboard","A",false)
key("Gamepad2","ButtonL1",false)
frame()
key("Keyboard","D",false)
for _=1,6 do frame() end
key("Keyboard","A",false)
for _=1,7 do frame() end
key("Keyboard","A",false)
for _=1,7 do frame() end
wheel(-1,false)
for _=1,7 do frame() end
key("Gamepad2","ButtonA",false)
key("Keyboard","W",false)
for _=1,16 do frame() end
local firstPad={UserInputType={Name="Gamepad1"},KeyCode={Name="ButtonL1"}}
local secondPad={UserInputType={Name="Gamepad2"},KeyCode={Name="ButtonL1"}}
input.InputBegan:fire(firstPad,false)
input.InputBegan:fire(firstPad,false)
input.InputBegan:fire(secondPad,false)
input.InputEnded:fire(firstPad)
input.InputEnded:fire(secondPad)
for _=1,12 do frame() end
local actual={}
for i=firstFree+1,#messages do
    local msg=messages[i]
    if msg[1]=="input" then for _,edge in ipairs(msg[2][6]) do table.insert(actual,edge[2]) end end
end
assert(table.concat(actual,",")=="L,LR,L,L,P,sDown,sUp,L,L",table.concat(actual,","))
assert(not latest("Unbanked") and not latest("Run not verified"))
leave()
awaitLabel(resume,55)
assert(not latest("Continue   ·   Level 200"))
touch(resume)
awaitLabel("LEVEL 1",900)
awaitLabel("Kick when they reach the posts",92)
assert(constructors.ImageLabel-stats.freed==created,"show reserve retained")
ui:Destroy()
assert(stats.alive==0 and stats.freed==constructors.ImageLabel)
players.PlayerRemoving:fire(human)
game.exit()
services.sound()
print("Studio doubles verified launch, artwork, input, focus, pause, death, retry, Free Play 200, wheel, rolled chord, Continue and cleanup",created,stats.peak,#messages)
