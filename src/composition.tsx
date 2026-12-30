import type { CSSProperties } from "react";
import {
  AbsoluteFill,
  Composition,
  Html5Audio,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  registerRoot,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { CompositionProps } from "./timeline.ts";

function Video(props: CompositionProps) {
  const frame = useCurrentFrame();
  const { width } = useVideoConfig();
  const current = props.scenes.find(
    ({ from, duration }) => frame >= from && frame < from + duration,
  );
  const caption = current?.captions.find(({ from, until }) => frame >= from && frame < until);
  const closing = props.closing && frame >= Math.max(0, props.duration - 54);
  const headline = closing ? props.closing : frame < 66 ? props.title : undefined;
  const fontSize = Math.round(width * 0.052);
  const margin = `${props.safeSide}%`;
  const pill: CSSProperties = {
    background: props.palette.background,
    color: props.palette.foreground,
    borderLeft: `0.12em solid ${props.palette.accent}`,
    padding: "0.34em 0.56em",
    overflowWrap: "anywhere",
    lineHeight: 1.14,
  };
  const labelOpacity = current
    ? interpolate(
        frame - current.from,
        [0, Math.min(8, Math.max(1, current.duration - 1))],
        [0, 1],
        { extrapolateRight: "clamp" },
      )
    : 0;

  return (
    <AbsoluteFill
      style={{
        background: props.palette.background,
        fontFamily: props.font ? "CampaignFont, sans-serif" : "sans-serif",
      }}
    >
      {props.font && (
        <style>{`@font-face{font-family:CampaignFont;src:url("${staticFile(props.font)}")}`}</style>
      )}
      {props.scenes.map((scene) => (
        <Sequence key={scene.from} from={scene.from} durationInFrames={scene.duration}>
          <AbsoluteFill
            style={scene.zone === "center" ? { top: "26%", height: "47%", overflow: "hidden" } : {}}
          >
            <OffthreadVideo
              src={staticFile(scene.video)}
              trimBefore={scene.trimBefore}
              muted={scene.muted}
              style={{
                width: "100%",
                height: "100%",
                objectFit: scene.fit,
                objectPosition: `${scene.focusX}% ${scene.focusY}%`,
              }}
            />
          </AbsoluteFill>
          {scene.narration && (
            <Html5Audio
              src={staticFile(scene.narration.file)}
              trimBefore={scene.narration.trimBefore}
              volume={scene.narration.gain}
            />
          )}
        </Sequence>
      ))}
      {props.music && <Html5Audio src={staticFile(props.music.file)} volume={props.music.gain} />}
      {headline && (
        <div
          style={{ position: "absolute", top: `${props.safeTop}%`, left: margin, right: margin }}
        >
          {props.logo && (
            <Img
              src={staticFile(props.logo)}
              style={{
                width: width * 0.12,
                marginBottom: width * 0.025,
                maxHeight: width * 0.1,
                objectFit: "contain",
                objectPosition: "left",
              }}
            />
          )}
          <div style={{ ...pill, fontSize, fontWeight: 750 }}>{headline}</div>
        </div>
      )}
      {current?.label && (
        <div
          style={{
            ...pill,
            position: "absolute",
            left: margin,
            right: margin,
            top: "24%",
            fontSize: fontSize * 0.52,
            fontWeight: 700,
            opacity: labelOpacity,
            transform: `translateY(${(1 - labelOpacity) * 12}px)`,
          }}
        >
          {current.label}
        </div>
      )}
      {props.burntCaptions && caption && (
        <div
          style={{
            ...pill,
            position: "absolute",
            left: margin,
            right: margin,
            bottom: `${props.safeBottom}%`,
            fontSize: fontSize * 0.78,
            textAlign: "center",
            fontWeight: 650,
          }}
        >
          {caption.text}
        </div>
      )}
    </AbsoluteFill>
  );
}

const defaults: CompositionProps = {
  width: 1080,
  height: 1920,
  duration: 1,
  palette: { background: "#111111", foreground: "#FFFFFF", accent: "#CCFF33" },
  safeTop: 10,
  safeBottom: 18,
  safeSide: 10,
  burntCaptions: true,
  scenes: [],
};

function Root() {
  return (
    <Composition
      id="campaign"
      component={Video}
      width={1080}
      height={1920}
      fps={30}
      durationInFrames={1}
      defaultProps={defaults}
      calculateMetadata={({ props }) => ({
        width: props.width,
        height: props.height,
        durationInFrames: props.duration,
      })}
    />
  );
}

registerRoot(Root);
