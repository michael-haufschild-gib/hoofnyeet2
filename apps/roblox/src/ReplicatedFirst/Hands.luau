local input=game:GetService("UserInputService")
local gui=game:GetService("GuiService")
local function stamp(key)
    local kind=key.UserInputType.Name
    if kind=="Touch" then return key,kind end
    if kind=="MouseButton1" or kind=="MouseButton2" or kind=="MouseButton3" then
        return kind,kind
    end
    if kind=="Keyboard" then return key.KeyCode.Name,nil end
    if string.match(kind,"^Gamepad[1-8]$") then
        local name=key.KeyCode.Name
        return kind..":"..name,nil,name
    end
    return nil,nil
end

local function connect(session,app,root)
    local held={}
    session(input.InputBegan,function(key,handled)
        local now=os.clock()
        if handled or input:GetFocusedTextBox() or gui.MenuIsOpen then return end
        local id,kind,symbol=stamp(key)
        if not id or held[id] or app.draw.w==nil then return end
        held[id]=true
        app.reducedMotion=gui.ReducedMotionEnabled
        if kind then
            local pt=key.Position
            local corner=root.AbsolutePosition
            app:contact(id,kind,pt.X-corner.X,pt.Y-corner.Y,now)
        else
            app:key(symbol or id,now,id)
        end
    end)
    session(input.InputChanged,function(key,handled)
        if key.UserInputType.Name~="MouseWheel" or key.Position.Z==0 then return end
        if handled or input:GetFocusedTextBox() or gui.MenuIsOpen then return end
        app:wheel(os.clock())
    end)
    session(input.InputEnded,function(key)
        local now=os.clock()
        local id=stamp(key)
        if id then
            held[id]=nil
            app:release(id,now,key.UserInputState==Enum.UserInputState.Cancel)
        end
    end)
    local function blur()
        table.clear(held)
        app:blur(os.clock())
    end
    session(input.WindowFocusReleased,blur)
    session(input.GamepadDisconnected,blur)
    session(input.TextBoxFocused,blur)
    session(gui.MenuOpened,function()
        blur()
        if app.screen=="arena" then app:command("pause",os.clock()) end
    end)
    return function()
        local name=input.PreferredInput.Name
        if name=="Gamepad" then return "gamepad" end
        return if name=="KeyboardAndMouse" then "desktop" else "mobile"
    end
end
return connect
