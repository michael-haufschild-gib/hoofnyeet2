-- Diagnostic-only hooks capture actual stream arguments on each simulated tick.
-- Require the random binding before the modules that take a local alias.
local streams=J.new(0)
local random=require("./core_random")
local nextStream=random.stream
local tick=0
random.stream=function(seed,label,...)
    local result=nextStream(seed,label,...)
    J.push(streams,{tick=tick,seed=seed,label=label,keys=J.args(...),state=result.s})
    return result
end
local game=require("./game_def").furySim
local step=game.step
game.step=function(...)
    tick+=1
    return step(...)
end
