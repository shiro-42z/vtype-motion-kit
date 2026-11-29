// Sample both feather groups on one clock, also used by the standalone weapon insert.
(() => {
  const axisX=1/Math.hypot(1,.32), axisY=.32*axisX;
  window.luluSwingWingStroke = (sourceFrame,upper) => {
    const phase=2*Math.PI*sourceFrame/29+.37;
    const fold=(1-Math.cos(phase+.12*Math.sin(phase)))/2;
    // Compression is mirrored across the actual oblique shaft. Both tips also
    // trail the gem along the same shaft direction during the return stroke.
    const transverse=(upper ? 1 : -1)*(-42+116*fold);
    const axial=22*Math.sin(phase)-12*fold;
    const dx=axisX*axial-axisY*transverse, dy=axisY*axial+axisX*transverse;
    return span => {
      const gain=span*span*(1.40-.40*span);
      return [gain*dx,gain*dy];
    };
  };
})();
