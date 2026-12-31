export function engine() {
  const ctx=new AudioContext()
  const gain=ctx.createGain()
  gain.gain.value=.04
  gain.connect(ctx.destination)
  const filter=ctx.createBiquadFilter()
  filter.connect(gain)
  const motors=[1,2.01,3.98].map(ratio=>{
    const wave=ctx.createOscillator()
    wave.type='sawtooth'
    wave.connect(filter)
    wave.start()
    return {wave,ratio}
  })
  const noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate)
  const samples=noise.getChannelData(0)
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  const rain=ctx.createBufferSource(),wind=ctx.createGain()
  rain.buffer=noise
  rain.loop=true
  rain.connect(wind).connect(ctx.destination)
  wind.gain.value=.012
  rain.start()
  return {
    mute(value){if(value)ctx.suspend();else ctx.resume()},
    update({speed,rpm},gas){
      const now=ctx.currentTime
      for(const {wave,ratio} of motors)wave.frequency.setTargetAtTime(ratio*rpm/30,now,.04)
      filter.frequency.setTargetAtTime(rpm*(gas?.21:.1),now,.08)
      gain.gain.setTargetAtTime(gas?.072:.028,now,.1)
      wind.gain.setTargetAtTime(.012+Math.abs(speed)*.00048,now,.12)
    }
  }
}
