-- Timing sample on the verified CLI. Studio and live server capacity are separate measurements.
local J=require("../work/cli/Fury/shared/js")
local Replay=require("../work/cli/Server/Replay")
local Wire=require("../work/cli/Fury/bank/Wire")
local C=require("../work/cli/Fury/bank/Codec")
local cases=require("../work/exercises")
local target=J.find(cases.scripts,function(item) return item.name=="siege-stop36.json" end)
assert(target and target.opening.resume.stop==36)
local function windows(file)
    local edge=0
    local result=0
    local packets={}
    for first=1,file.endTick,12 do
        local last=math.min(file.endTick,first+11)
        local taps={}
        local marks={}
        while edge<file.inputs.length and file.inputs[edge][0]<=last do
            local row=file.inputs[edge]
            table.insert(taps,{row[0],Wire.encode(row[1])})
            edge+=1
        end
        while result<file.rows.length and file.rows[result].tick<=last do
            local row=file.rows[result]
            table.insert(marks,{row.tick,C.witness(row.save)})
            result+=1
        end
        table.insert(packets,{"round",#packets+1,1,first,last,taps,marks,"step"})
    end
    return packets
end
local events=windows(target)
local function trial(n)
    local copies={}
    for i=1,n do
        local save=C.unpack(C.pack(target.initial))
        save.tutorialDone=true
        local ticket=Replay.issue(77+i,"round","continue",save,23,0,0,"test")
        copies[i]=Replay.new(ticket)
    end
    local samples={}
    local maximum=0
    local total=0
    local ticks=0
    for index,event in ipairs(events) do
        for beat=1,6 do
            local elapsed=os.clock()
            for i,host in ipairs(copies) do
                if beat==1 then assert(host:accept(77+i,event,index/10),index) end
                ticks+=host:drain(8)
                assert(not host.problem,host.problem)
            end
            local ms=(os.clock()-elapsed)*1000
            table.insert(samples,ms)
            maximum=math.max(maximum,ms)
            total+=ms
        end
        for _,host in ipairs(copies) do assert(host.ack==index) end
    end
    assert(ticks==n*target.endTick)
    for _,host in ipairs(copies) do
        assert(host.state.tally.score==target.score)
        assert(#host.writes==target.rows.length)
    end
    table.sort(samples)
    print("Synchronized replay",n,ticks,#samples,
        string.format("mean %.3f ms, p95 %.3f ms, p99 %.3f ms, peak %.3f ms",
            total/#samples,samples[math.ceil(#samples*0.95)],samples[math.ceil(#samples*0.99)],maximum))
end
trial(1)
trial(4)
