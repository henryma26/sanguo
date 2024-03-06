# -*- coding: utf-8 -*-
"""
Created on Wed Mar  6 17:02:22 2024

@author: henryma
"""

import gym
import time

env = gym.make("CartPole-v1", render_mode='human')

print(env.observation_space)

print(env.action_space)

for _ in range(1000):
    # Reset the environment for each episode
    observation = env.reset()

    # Interact with the environment until done
    done = False
    while not done:
        # Choose an action (replace with your decision-making logic)
        action = env.action_space.sample()
        

        # Take the action and observe the outcome
        observation, reward, done, extra, info = env.step(action)
        print(observation)

        # Optionally, render the environment for visualization
        env.render()

        # Sleep for a short time to slow down the simulation
        time.sleep(0.01)

env.close()
