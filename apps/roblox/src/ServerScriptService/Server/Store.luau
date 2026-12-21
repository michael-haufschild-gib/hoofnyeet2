local Codec=require("../Fury/bank/Codec")
local J=require("../Fury/shared/js")
local Save=require("../Fury/shared/games_fury_src_save_save").FURY_SAVE
local Store={}

-- Codec.pack emits only scalars and dense arrays in a deterministic field order.
local function same(a,b)
    if a==b then return true end
    if type(a)~="table" or type(b)~="table" or #a~=#b then return false end
    for i=1,#a do if not same(a[i],b[i]) then return false end end
    return true
end
local function intact(record,save)
    local expected=Codec.pack(save)
    if record.version==Save.version then return same(record.data,expected) end
    -- Historical checkpoints change shape. Their owner, progress and totals survive.
    local raw=Codec.unpack(record.data)
    if raw.run~=J.null then
        local old,new=raw.run,save.run
        assert(not J.nilish(new) and old.seed==new.seed and old.stop==new.stop and old.tries==new.tries)
        assert(old.tally.score==new.tally.score and old.tally.hits==new.tally.hits)
        raw.run=new
    end
    return same(Codec.pack(raw),expected)
end
local fields={format=true,id=true,version=true,rev=true,data=true}
local function decode(record)
    if record==nil then return {rev=0,id="",save=Save.fresh()} end
    assert(type(record)=="table" and getmetatable(record)==nil)
    for name in pairs(record) do assert(fields[name]) end
    assert(J.safe(record.rev) and record.rev>=1 and record.format==1)
    assert(type(record.id)=="string" and #record.id>0 and #record.id<=128 and utf8.len(record.id))
    local save=Codec.upgrade(record.version,record.data)
    assert(intact(record,save),"profile would lose data")
    return {rev=record.rev,id=record.id,save=save}
end
local function key(user)
    assert(J.safe(user))
    return "fury-"..tostring(user)
end
function Store.read(backend,user)
    return decode(backend:read(key(user),user))
end
function Store.transaction(prior,id,save)
    return {
        before=prior.rev, version=Save.version, id=id, data=Codec.pack(save),
        rev=prior.rev+1, format=1,
    }
end
function Store.commit(backend,user,change,operation)
    local proposed={version=change.version,rev=change.rev,format=change.format,id=change.id,data=change.data}
    local valid=pcall(decode,proposed)
    if not valid or change.version~=Save.version or not J.safe(change.before)
        or change.before<0 or change.before>=change.rev then return "blocked",nil end
    local status,latest="retry",nil
    local function apply(current)
        status,latest="retry",nil
        if operation and operation.cancelled then return nil end
        local ok,read=pcall(decode,current)
        if not ok or read.rev<change.before then status="blocked" return nil end
        latest=read
        if read.id==change.id then
            status=if change.rev==read.rev and change.version==current.version
                and same(change.data,current.data) then "duplicate" else "conflict"
            return nil
        end
        if read.rev~=change.before then status="conflict" return nil end
        local prior=operation and operation.prior
        if prior and (prior.rev~=read.rev or prior.id~=read.id
            or not same(Codec.pack(prior.save),Codec.pack(read.save))) then
            status,latest="blocked",nil
            return nil
        end
        status="accepted"
        return proposed
    end
    local ok,result=pcall(function() return backend:update(key(user),apply,user) end)
    if not ok then return "retry",nil end
    if status~="accepted" then return status,latest end
    local confirmed,record=pcall(decode,result)
    if not confirmed or record.id~=change.id or record.rev~=change.rev
        or result.version~=change.version or not same(result.data,change.data) then return "retry",nil end
    return status,record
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
