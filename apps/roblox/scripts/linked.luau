-- Test harness only. The solver, vocabulary, tables and data modules come directly from
-- the place's linked ModuleScript bodies. Missing modules cannot fall back to CLI files.
local files=require("./studio-fixture").scripts
local shared="ReplicatedStorage/Fury/shared/"
local cache,busy={},{}
local game={}
local function child(parent,id)
    return {path=parent.path.."/"..id,WaitForChild=child}
end
function game:GetService(id)
    assert(id=="ReplicatedStorage","sim attempted a device or server dependency")
    return {path=id,WaitForChild=child}
end
local function linked(node)
    local path=node.path
    if cache[path] then return cache[path] end
    assert(path:sub(1,#shared)==shared and not busy[path],path)
    local source=assert(files[path],path)
    busy[path]=true
    local chunk=assert(loadstring(source,path))
    setfenv(chunk,setmetatable({game=game,require=linked},{__index=getfenv()}))
    cache[path]=assert(chunk())
    busy[path]=nil
    return cache[path]
end
local J=linked({path=shared.."js"})
local function helper(source,name,wire)
    local chunk=assert(loadstring(source,name))
    local function dependency(id)
        if id=="./js" then return J end
        if id=="./wire" then return assert(wire) end
        assert(id=="./game_def")
        return linked({path=shared.."game_def"})
    end
    setfenv(chunk,setmetatable({require=dependency},{__index=getfenv()}))
    return chunk()
end
