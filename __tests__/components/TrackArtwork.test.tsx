import React from 'react';
import { Image } from 'react-native';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { TrackArtwork } from '../../src/components/TrackArtwork';

describe('TrackArtwork', () => {
  it('tries the next cover after one failed to load', () => {
    let renderer: ReactTestRenderer;
    act(() => {
      renderer = create(<TrackArtwork uri="file:///missing.jpg" />);
    });

    act(() => {
      renderer.root.findByType(Image).props.onError();
    });
    expect(renderer!.root.findAllByType(Image)).toHaveLength(0);

    act(() => {
      renderer.update(<TrackArtwork uri="file:///next.jpg" />);
    });
    expect(renderer!.root.findByType(Image).props.source).toEqual({ uri: 'file:///next.jpg' });
  });
});
