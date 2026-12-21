local Codec=require("../Fury/bank/Codec")
local J=require("../Fury/shared/js")
local Save=require("../Fury/shared/games_fury_src_save_save").FURY_SAVE
local Store={}

local function decode(record)
    if record==nil then return {rev=0,id="",save=Save.fresh()} end
    assert(type(record)=="table" and J.safe(record.rev) and record.rev>=1)
    assert(record.format==1 and type(record.id)=="string" and #record.id<=128)
    return {rev=record.rev,id=record.id,save=Codec.upgrade(record.version,record.data)}
end
local function key(user)
    assert(J.safe(user))
    return "fury-"..tostring(user)
end
function Store.read(backend,user)
    return decode(backend:read(key(user)))
end
function Store.transaction(prior,id,save)
    return {
        before=prior.rev, version=Save.version, id=id, data=Codec.pack(save),
        rev=prior.rev+1, format=1,
    }
end
function Store.commit(backend,user,change)
    local status,latest="retry",nil
    local function apply(current)
        local ok,read=pcall(decode,current)
        if not ok then status="blocked" return nil end
        latest=read
        if read.id==change.id and change.rev==read.rev then
            status="duplicate"
            return nil
        end
        if read.rev~=change.before then status="conflict" return nil end
        status="accepted"
        return {version=change.version,rev=change.rev,format=1,id=change.id,data=change.data}
    end
    local ok,result=pcall(function() return backend:update(key(user),apply) end)
    if not ok then return "retry",nil end
    if status~="accepted" then return status,latest end
    if not result then return "retry",nil end
    return status,decode(result)
end
function Store.memory()
    local data={}
    local backend={}
    function backend:read(k) return data[k] end
    function backend:update(k,fn)
        local result=fn(data[k])
        if result~=nil then data[k]=result end
        return result
    end
    return backend
end
return Store
