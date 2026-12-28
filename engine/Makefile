# make -C engine
CXXFLAGS = -O3 -std=c++17 -march=native -w
.PHONY: all
MAKEFLAGS += -r
all: extract sim gbm born flow clip moves shock maker
extract: extract.c
	$(CC) -O3 -w -o $@ $< -lz
gbm: gbm.cpp
	$(CXX) $(CXXFLAGS) -o $@ $< -lpthread
%: %.cpp book.h
	$(CXX) $(CXXFLAGS) -o $@ $< -lz
