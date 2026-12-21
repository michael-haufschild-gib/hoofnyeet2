local J=require("./js")
local encode=require("./wire")
local game=require("./game_def").furySim
return function(log, every, first, last)
    local header, inputs=log.header, log.inputs
    assert(header.format==1 and game.id==header.game and game.rules==header.rules and game.hz==header.hz,"stale rules")
    local output=J.new(0)
    local state=game.create(header.options, output)
    local index=0
    local window=J.new(0)
    local events=J.new(0)
    local actions=J.new(0)
    local applied=J.new(0)
    for tick=0,last or log["end"] do
        local begin=index
        if tick>0 then
            J.resize(actions,0)
            while inputs[index] and inputs[index][0]==tick do
                local action=inputs[index][1]
                J.push(actions,action)
                J.push(applied,J.args(tick,action))
                index+=1
            end
            J.resize(output,0)
            game.step(state,actions,output)
        end
        if first~=nil then
            if tick>=first then print(encode({tick=tick,inputIndex=begin,state=state,events=output})) end
        else
            for i=0,output.length-1 do
                local pair=J.args(tick,output[i])
                J.push(window,pair)
                J.push(events,pair)
            end
            if tick%every==0 or tick==log["end"] then
                print(encode({tick=tick,index=index,state=state,events=window}))
                J.resize(window,0)
            end
        end
    end
    if first==nil then
        assert(index==inputs.length,"missing actions")
        print(encode({summary=game.summary(state,events),inputs=applied}))
    end
end
